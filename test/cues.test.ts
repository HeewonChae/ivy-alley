import assert from "node:assert/strict";
import test from "node:test";
import { secondsToBeat } from "../src/cues.ts";
import { ahead, JUMP_COOLDOWN_STEPS, type Dir } from "../src/round.ts";
import { fallen } from "../src/trails.ts";
import { CELLS_PER_SECOND, GRID_CELLS, RUNNERS } from "../src/tuning.ts";
import { dodge, movesOf, openField, playOut, Screen } from "./screen.ts";

console.log = console.warn = () => {};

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

test("0번 창만 얼어 판이 바뀌었다 돌아와도 새 판의 지난 소리가 나지 않고, 그 뒤의 소리는 제때 난다", () => {
  for (let seed = 1; seed <= 3; seed++) {
    const screen = new Screen(seed);
    while (screen.play.firm.steps < 12) screen.run();
    const { number } = screen.play;
    const theirs = screen.paths[1]!;
    screen.hidden = screen.frozen = true;
    while (theirs.play?.number === number || !theirs.play || theirs.play.firm.steps < 40) screen.run();
    screen.heard.length = 0;
    screen.comeBack(Infinity);
    const { play } = screen;
    assert.ok(play.number !== number && play.firm.steps >= 40);
    for (let i = 0; i < 4; i++) screen.run();
    assert.deepEqual(screen.heard, [], `씨앗 ${seed}`);
    for (let i = 0; i < 2; i++) screen.run();
    screen.heard.length = 0;
    const { steps } = play.firm;
    while (!play.next) screen.run();
    // 탈락한 걸음은 버틴 걸음의 다음이다.
    const fell = new Set(play.firm.round.runners.filter(fallen).map((r) => r.steps + 1).filter((step) => step > steps));
    const heard = new Set(screen.heard.filter(({ sound }) => ["out", "hit", "fall"].includes(sound)).map((each) => each.steps));
    assert.ok(fell.size > 2);
    assert.deepEqual(heard, fell, `씨앗 ${seed}`);
  }
});

test("가렸다 돌아온 뒤 밀린 박자가 여러 프레임에 나뉘어 닿아도 지난 소리가 나지 않는다", () => {
  const screen = new Screen(1);
  while (screen.play.firm.steps < 12) screen.run();
  const before = screen.play.firm.round.runners.filter(fallen).length;
  screen.hidden = screen.frozen = true;
  for (let i = 0; i < 300; i++) screen.run();
  screen.heard.length = 0;
  screen.comeBack(20);
  assert.ok(screen.play.firm.round.runners.filter(fallen).length > before + 1);
  assert.deepEqual(screen.heard, []);
});

test("음악의 첫 박은 달리기 시작하는 걸음 1의 세 걸음 앞에 두고, 그 뒤면 3으로 나누어 1이 남는 다음 걸음에 둔다", () => {
  const beatOf = (step: number) => Math.round(step + secondsToBeat(step) * CELLS_PER_SECOND);
  assert.deepEqual([-12.4, -5, -2, -1.9, 1, 1.1, 100.5].map(beatOf), [-2, -2, -2, 1, 1, 4, 103]);
});

for (const [name, come] of [
  ["새로 온 창", (screen: Screen) => screen.visit((room) => room.enter("guest"))],
  // 뛰던 사람의 페이지가 나감 없이 죽어, 제 캐릭터가 아직 달리는 판을 받는다.
  ["돌아온 창", (screen: Screen) => {
    screen.room.windows[0]!.phase = "closed";
    screen.visit((room) => room.revisit(0));
  }],
] as const) {
  test(`도는 판을 받은 화면에는 지난 소리와 효과가 없고, 그 뒤의 탈락 소리는 제때 난다. 꺾기, 내 탈락, 내 담의 소리는 없다: ${name}`, (t: any) => {
    // 왕복을 재는 때를 난수로 골라, 두면 돌릴 때마다 판이 달라진다.
    t.mock.method(Math, "random", () => 0.5);
    let rests = 0, fell = 0, turned = 0, running = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const screen = new Screen(seed);
      // 살아 있는 사람은 끝까지 피해 달린다.
      const run = () => {
        for (const each of screen.paths) {
          const move = each.play?.me.rank === null && each.play.firm.steps > 0 ? dodge(each) : null;
          if (move !== null && each.ask(move) && each !== screen.path && screen.path.watching && move !== "jump") turned++;
        }
        screen.run();
      };
      while (!screen.play.firm.round.runners.some(fallen)) run();
      come(screen);
      const { path, effects, trails } = screen;
      const { firm: { round, steps }, me } = path.watching!;
      assert.equal(me, null);
      const before = round.runners.filter(fallen).length;
      const { id } = round.runners.find((r) => !fallen(r))!;
      screen.target = id;
      screen.each = () => {
        // 받은 때의 탈락과 먼지는 다 지난 것이다.
        for (const out of effects.outs.slice(0, before)) assert.equal(out.since, -Infinity);
        // 뛰는 창처럼 달려, 길의 끝에서 기다리지 않는다.
        for (const r of path.watching!.ahead.runners) if (r.rank === null && trails.rests(r.id, screen.at)) rests++;
      };
      running += Number(round.runners[0]!.rank === null);
      for (let i = 0; i < 4; i++) run();
      assert.ok(effects.outs.length >= before);
      assert.ok(effects.dusts.every((dust) => dust.since === -Infinity || dust.step > steps));
      assert.deepEqual(screen.heard, []);
      for (let i = 0; i < 2; i++) run();
      screen.heard.length = 0;
      const from = path.watching!.firm.steps;
      while (!round.ended) run();
      screen.run();
      const after = new Set(round.runners.filter(fallen).map((r) => r.steps + 1).filter((step) => step > from));
      assert.deepEqual(new Set(screen.heard.filter(({ sound }) => sound === "fall").map((each) => each.steps)), after, `씨앗 ${seed}`);
      assert.deepEqual(["turn", "out", "hit"].map((sound) => screen.count(sound as "turn")), [0, 0, 0]);
      assert.equal(screen.count("win"), Number(round.runners.some(({ rank }) => rank === 1)));
      fell += after.size;
    }
    assert.equal(rests, 0);
    // 0번 자리의 캐릭터가 달리는 중에 받은 판이 있고, 받은 뒤에 꺾은 사람이 있다.
    assert.ok(running > 1 && turned > 1, `${running} ${turned}`);
    assert.ok(fell > 8, `${fell}`);
  });
}
