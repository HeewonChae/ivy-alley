import assert from "node:assert/strict";
import test from "node:test";
import { Cues } from "../src/cues.ts";
import { News } from "../src/news.ts";
import { RoundPath, type Play } from "../src/path.ts";
import { ahead, JUMP_COOLDOWN_STEPS, type Dir, type Move } from "../src/round.ts";
import type { Sound } from "../src/speaker.ts";
import { fallen, Trails } from "../src/trails.ts";
import { AWAY_SECONDS, GRID_CELLS, RUNNERS } from "../src/tuning.ts";
import { ROOM_KEY, writeRoom } from "../src/values.ts";
import { FakeRoom, type Bundle } from "./fake-room.ts";

console.log = console.warn = () => {};

const FRAME_MS = 20;
const TICK_MS = 100;

// 사람 둘이 선 방의 첫 판을 0번 창의 화면으로 본다. main.ts처럼 박자마다 굳은 판을, 프레임마다 앞선 판을 잇는다.
class Screen {
  readonly room: FakeRoom;
  readonly paths: RoundPath[];
  readonly heard: { sound: Sound; at: number; steps: number }[] = [];
  now = 0;
  at = 0;
  // 따라가는 쪽. null이면 나다.
  target: number | null = null;
  hidden = false;
  // 박자가 오지 않고 쌓이는 중이다.
  frozen = false;
  trails!: Trails;
  private news!: News;
  private cues!: Cues;
  private drawnAt = 0;
  private readonly kept: Bundle[] = [];

  constructor(seed: number, delay = 2) {
    this.room = new FakeRoom(2, { delay, shared: { [ROOM_KEY]: writeRoom(seed) } });
    this.paths = this.room.windows.map((window) => new RoundPath(window, () => this.now));
    while (!this.paths[0]!.play) this.tick();
  }

  get play(): Play {
    return this.paths[0]!.play!;
  }

  get other() {
    return this.play.firm.round.runners.find((r) => r.seat === 1)!;
  }

  count(sound: Sound) {
    return this.heard.filter((each) => each.sound === sound).length;
  }

  // 한 박자를 받고 그 사이의 프레임을 그린다.
  run() {
    this.tick();
    for (let i = 0; i < TICK_MS / FRAME_MS; i++) {
      this.now += FRAME_MS;
      if (!this.hidden) this.draw();
    }
  }

  private tick() {
    this.kept.push(this.room.close());
    if (this.frozen) return;
    for (const bundle of this.kept.splice(0)) {
      this.room.windows.forEach((window) => window.receive(bundle));
      const { play } = this.paths[0]!;
      if (!play) continue;
      if (!this.trails) {
        this.trails = new Trails(play.firm.round, play.me.id);
        this.news = new News(play);
        this.cues = new Cues(this.trails, this.news, (sound) => this.heard.push({ sound, at: this.at, steps: play.firm.steps }));
      } else if (play.firm.steps > this.trails.steps) {
        this.trails.settle(play.firm.round);
        this.news.settle(this.now / 1000);
      }
    }
  }

  private draw() {
    const [path, theirs] = this.paths as [RoundPath, RoundPath];
    const { play } = this;
    const seconds = (this.now - this.drawnAt) / 1000;
    this.drawnAt = this.now;
    const away = seconds > AWAY_SECONDS;
    this.at = path.look(this.now, seconds, away);
    const step = Math.max(Math.floor(this.at), play.firm.steps);
    if (play.stale || step !== play.aheadSteps || away) {
      this.trails.forget();
      path.foresee(step, (round) => this.trails.extend(round));
      this.trails.correct(this.at, away);
    }
    this.cues.look(play, this.at, path.secondsToStart(this.now), this.target ?? play.me.id, away);
    if (!theirs.play) return;
    const theirStep = Math.max(Math.floor(theirs.look(this.now, seconds, away)), theirs.play.firm.steps);
    if (theirs.play.stale || theirStep !== theirs.play.aheadSteps) theirs.foresee(theirStep, () => {});
  }
}

// 두 칸 앞이 막히면 빈 쪽으로 꺾고, 넘을 수 있으면 먼저 넘는다.
function dodge({ play }: RoundPath): Move | null {
  const { ahead: round, me } = play!;
  const r = round.runners[me.id]!;
  const open = (dir: Dir) => [1, 2].every((by) => {
    const { x, y } = ahead(r, dir, by);
    return x >= 0 && y >= 0 && x < GRID_CELLS && y < GRID_CELLS && round["cells"][(y + 1) * (GRID_CELLS + 2) + x + 1] === 0;
  });
  if (open(r.dir)) return r.steps % 9 === 8 ? (((r.dir + 1) % 4) as Dir) : null;
  if (r.cooldown === 0) return "jump";
  return [1, 3].map((by) => ((r.dir + by) % 4) as Dir).find(open) ?? null;
}

// 판의 끝까지 간다. 그 뒤로 조금 더 그려 마지막 착지까지 본다.
function playOut(screen: Screen, each: () => void = () => {}) {
  while (!screen.play.next) {
    each();
    for (const path of screen.paths) {
      const move = path.play && !fallen(path.play.me) && path.play.firm.steps > 0 ? dodge(path) : null;
      if (move !== null) path.ask(move);
    }
    screen.run();
  }
  for (let i = 0; i < 15; i++) screen.run();
}

// 굳은 길에서 그쪽이 뜨고 내려앉은 걸음
function movesOf(trails: Trails, id: number) {
  const steps = Array.from({ length: trails.steps + 1 }, (_, i) => i + 1);
  return { rises: steps.filter((k) => trails.rises(id, k)), lands: steps.filter((k) => trails.lands(id, k)) };
}

test("출발을 두 번 세고, 달리기 시작하는 프레임에 출발 소리가 한 번 난다", () => {
  const screen = new Screen(1);
  // 출발할 쪽을 고르는 것은 꺾기가 아니다.
  screen.paths[0]!.ask(((screen.play.me.dir + 1) % 4) as Dir);
  while (screen.at < 2) screen.run();
  assert.deepEqual(screen.heard.map(({ sound }) => sound), ["count", "count", "start"]);
  const [, , start] = screen.heard;
  assert.ok(start!.at >= 1 && start!.at < 1.2);
});

test("판마다 꺾기, 담 넘기, 착지, 탈락, 1등이 한 번씩 난다. 내 입력이 늦게 먹어 고쳐 그려도 같다", () => {
  let jumps = 0, late = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const screen = new Screen(seed);
    const { me } = screen.play;
    // 왕복이 갑자기 길어졌다 돌아온다.
    playOut(screen, () => (screen.room.delay = screen.play.firm.steps % 40 < 20 ? 2 : 6));
    const { trails, play: { firm: { round }, tally, inputs } } = screen;
    const { rises, lands } = movesOf(trails, me.id);
    for (const [sound, count] of [["turn", trails.turns(me, Infinity)], ["jump", rises.length], ["land", lands.length]] as const) {
      // 탈락하기 바로 전에 누른 것은 화면에만 보이고 굳은 판에는 없을 수 있다.
      const heard = screen.count(sound);
      assert.ok(heard >= count && heard <= count + inputs.kept.length, `씨앗 ${seed} ${sound}: ${heard} ${count}`);
    }
    const heard = screen.heard.filter(({ sound }) => sound === "jump");
    rises.forEach((rise, i) => assert.ok(heard[i]!.at >= rise - 6 && heard[i]!.at < rise + 0.3, `씨앗 ${seed}: ${heard[i]!.at} ${rise}`));
    assert.deepEqual([screen.count("out"), screen.count("win")], [Number(fallen(me)), Number(round.runners.some(({ rank }) => rank === 1))]);
    jumps += rises.length;
    late += tally.pressed - tally.onTime;
  }
  assert.ok(jumps > 2 && late > 0, `${jumps} ${late}`);
});

test("구경할 때는 따라가는 쪽의 뜀만 한 번씩 나고 꺾기는 나지 않는다", () => {
  let jumps = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const screen = new Screen(seed, 3);
    screen.target = screen.other.id;
    let turnsBefore = 0;
    playOut(screen, () => {
      if (!fallen(screen.play.me)) turnsBefore = screen.count("turn");
    });
    const { rises, lands } = movesOf(screen.trails, screen.target);
    assert.deepEqual([screen.count("jump"), screen.count("land")], [rises.length, lands.length], `씨앗 ${seed}`);
    assert.ok(screen.count("turn") <= turnsBefore + 1);
    jumps += rises.length;
  }
  assert.ok(jumps > 2, `${jumps}`);
});

// 지형지물을 치워 곧게 달리게 한 판
function openField(delay: number) {
  const screen = new Screen(1, delay);
  for (const { play } of screen.paths) {
    const cells = play!.firm.round["cells"];
    cells.forEach((cell, i) => cell > RUNNERS + 1 && (cells[i] = 0));
  }
  while (screen.play.firm.steps < 5) screen.run();
  return screen;
}

test("내 담 넘기가 늦게 닿아 화면에서 다시 뛰어도 소리는 한 번이다", () => {
  const screen = openField(2);
  const { me } = screen.play;
  screen.room.delay = 14;
  assert.ok(screen.paths[0]!.ask("jump"));
  while (screen.play.firm.steps < 24) screen.run();
  const { rises: [rise] } = movesOf(screen.trails, me.id);
  const jump = screen.heard.find(({ sound }) => sound === "jump")!;
  assert.ok(rise! - jump.at > 5 && !fallen(me), `${rise} ${jump.at}`);
  assert.deepEqual([screen.count("jump"), screen.count("land")], [1, 1]);
});

test("따라가는 쪽이 이미 뛴 것을 늦게 알아도 소리가 한 번 난다", () => {
  const screen = openField(4);
  screen.target = screen.other.id;
  screen.room.delay = 8;
  assert.ok(screen.paths[1]!.ask("jump"));
  while (screen.play.firm.steps < 20) screen.run();
  const { rises: [rise] } = movesOf(screen.trails, screen.target);
  const jump = screen.heard.find(({ sound }) => sound === "jump")!;
  assert.ok(jump.at - rise! > 1, `${rise} ${jump.at}`);
  assert.deepEqual([screen.count("jump"), screen.count("land")], [1, 1]);
});

test("다른 쪽으로 옮기면 옮기기 전에 뜬 것은 나지 않는다", () => {
  const screen = new Screen(1);
  while (screen.play.firm.steps < 3) screen.run();
  assert.ok(screen.paths[0]!.ask("jump"));
  screen.target = screen.other.id;
  while (screen.trails.rises(screen.play.me.id, Math.floor(screen.at) - 1) === false) screen.run();
  screen.target = null;
  while (screen.trails.lands(screen.play.me.id, Math.floor(screen.at) - 1) === false) screen.run();
  assert.deepEqual([screen.count("jump"), screen.count("land")], [0, 1]);
  assert.ok(JUMP_COOLDOWN_STEPS > screen.at);
});

test("내가 뛴 뒤 10초 안에 옮긴 상대의 뜀이 난다", () => {
  const screen = openField(2);
  for (const [id, path] of [[screen.play.me.id, screen.paths[0]!], [screen.other.id, screen.paths[1]!]] as const) {
    const before = screen.count("land");
    screen.target = id;
    screen.run();
    assert.ok(path.ask("jump"));
    while (screen.count("land") === before && screen.at < 30) screen.run();
  }
  assert.ok(screen.at < JUMP_COOLDOWN_STEPS);
  assert.deepEqual([screen.count("jump"), screen.count("land")], [2, 2]);
});

test("보고 있는데 박자가 1.5초 멎었다 몰려와도 내 탈락과 내 담에 부딪힌 상대의 소리가 난다", () => {
  const screen = openField(2);
  for (const { play } of screen.paths) {
    const { round } = play!.firm;
    const me = round.runners.find((r) => r.seat === 0)!;
    // 상대는 다음 걸음에 내 담에, 나는 그다음 걸음에 나무에 부딪힌다.
    const dir = ((me.dir + 1) % 4) as Dir;
    const beside = ahead(ahead(me, me.dir, -1), dir, -1);
    Object.assign(round.runners.find((r) => r.seat === 1)!, beside, { dir });
    const tree = ahead(me, me.dir, 2);
    round["cells"][(tree.y + 1) * (GRID_CELLS + 2) + tree.x + 1] = RUNNERS + 2;
  }
  screen.frozen = true;
  for (let i = 0; i < 15; i++) screen.run();
  assert.deepEqual([screen.count("hit"), screen.count("out")], [0, 0]);
  screen.frozen = false;
  for (let i = 0; i < 5; i++) screen.run();
  assert.deepEqual([screen.count("hit"), screen.count("out")], [1, 1]);
});

for (const [name, frozen] of [["박자는 그대로 온 탭", false], ["박자가 몰려온 탭", true]] as const) {
  test(`가렸다 열어도 지난 소리가 나지 않는다: ${name}`, () => {
    const screen = new Screen(1);
    while (screen.play.firm.steps < 12) screen.run();
    const fallenBefore = screen.play.firm.round.runners.filter(fallen).length;
    assert.ok(screen.paths[0]!.ask("jump"));
    screen.hidden = true;
    screen.frozen = frozen;
    for (let i = 0; i < 300; i++) screen.run();
    screen.heard.length = 0;
    screen.hidden = false;
    // 몰려온 박자는 첫 프레임 뒤에 닿는다.
    screen.run();
    screen.frozen = false;
    const { steps } = screen.play.firm;
    screen.run();
    assert.ok(screen.play.firm.steps > 100 && (!frozen || screen.play.firm.steps - steps > 100));
    assert.ok(screen.play.firm.round.runners.filter(fallen).length > fallenBefore + 1);
    assert.deepEqual(screen.heard, []);
  });
}
