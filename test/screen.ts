// 두 사람이 선 방의 판을 0번 창의 화면으로 보는 시험대. 소리와 효과의 테스트가 함께 쓴다.
import { Cues, Quiet } from "../src/cues.ts";
import { Effects } from "../src/effects.ts";
import { News } from "../src/news.ts";
import { RoundPath, type Play } from "../src/path.ts";
import { ahead, type Dir, type Move } from "../src/round.ts";
import type { Sound } from "../src/speaker.ts";
import { fallen, Trails, type Spot } from "../src/trails.ts";
import { AWAY_SECONDS, GRID_CELLS, RUNNERS } from "../src/tuning.ts";
import { ROOM_KEY, writeRoom } from "../src/values.ts";
import { FakeRoom, type Bundle } from "./fake-room.ts";

const FRAME_MS = 20;
const TICK_MS = 100;

// 사람 둘이 선 방의 첫 판을 0번 창의 화면으로 본다. main.ts처럼 박자마다 굳은 판을, 프레임마다 앞선 판을 잇는다.
export class Screen {
  readonly room: FakeRoom;
  readonly paths: RoundPath[];
  readonly heard: { sound: Sound; at: number; steps: number }[] = [];
  now = 0;
  at = 0;
  // 따라가는 쪽. null이면 나다.
  target: number | null = null;
  hidden = false;
  // 그 칸에 먼지를 가릴 것이 서 있는가
  covers: (cell: Spot) => boolean = () => false;
  // 프레임을 그릴 때마다 부른다.
  each = () => {};
  // 0번 창에 박자가 오지 않고 쌓이는 중이다.
  frozen = false;
  trails!: Trails;
  effects!: Effects;
  private news!: News;
  private cues!: Cues;
  private readonly quiet = new Quiet();
  private shown: Play | null = null;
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

  // 돌아온 첫 프레임을 그린 뒤, 쌓인 박자를 프레임마다 그만큼씩 받는다.
  comeBack(perFrame: number) {
    this.hidden = this.frozen = false;
    this.draw();
    while (this.kept.length > 0) {
      this.take(perFrame);
      this.now += FRAME_MS;
      this.draw();
    }
  }

  private tick() {
    const bundle = this.room.close();
    this.kept.push(bundle);
    if (!this.frozen) this.take(Infinity);
    this.room.windows[1]!.receive(bundle);
  }

  private take(count: number) {
    for (const bundle of this.kept.splice(0, count)) {
      this.room.windows[0]!.receive(bundle);
      this.quiet.tick(this.now / 1000);
      const { play } = this.paths[0]!;
      if (play && play !== this.shown) {
        this.at = 0;
        this.trails = new Trails(play.firm.round, play.me.id);
        this.effects = new Effects(this.trails);
        this.news = new News(play);
        this.cues = new Cues(this.trails, this.news, (sound) => {
          if (this.quiet.over(this.now / 1000)) this.heard.push({ sound, at: this.at, steps: play.firm.steps });
        });
      } else if (play && play.firm.steps > this.trails.steps) {
        this.trails.settle(play.firm.round);
        this.effects.settle(play.firm.round, play.gone);
        this.news.settle(this.now / 1000);
      }
      this.shown = play;
    }
  }

  private draw() {
    const [path, theirs] = this.paths as [RoundPath, RoundPath];
    const { play } = this;
    const seconds = (this.now - this.drawnAt) / 1000;
    this.drawnAt = this.now;
    const away = seconds > AWAY_SECONDS;
    if (away) this.quiet.begin();
    this.at = path.look(this.now, seconds, away);
    const step = Math.max(Math.floor(this.at), play.firm.steps);
    if (play.stale || step !== play.aheadSteps || away) {
      this.trails.forget();
      path.foresee(step, (round) => this.trails.extend(round));
      this.trails.correct(this.at, away);
    }
    this.effects.look(this.at, this.now / 1000, this.quiet.over(this.now / 1000), this.covers);
    this.each();
    this.cues.look(play, this.at, path.secondsToStart(this.now), this.target ?? play.me.id);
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
export function playOut(screen: Screen, each: () => void = () => {}) {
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
export function movesOf(trails: Trails, id: number) {
  const steps = Array.from({ length: trails.steps + 1 }, (_, i) => i + 1);
  return { rises: steps.filter((k) => trails.rises(id, k)), lands: steps.filter((k) => trails.lands(id, k)) };
}

// 지형지물을 치워 곧게 달리게 한 판
export function openField(delay: number) {
  const screen = new Screen(1, delay);
  for (const { play } of screen.paths) {
    const cells = play!.firm.round["cells"];
    cells.forEach((cell, i) => cell > RUNNERS + 1 && (cells[i] = 0));
  }
  while (screen.play.firm.steps < 5) screen.run();
  return screen;
}
