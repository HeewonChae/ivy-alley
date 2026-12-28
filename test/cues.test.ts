import assert from "node:assert/strict";
import test from "node:test";
import { secondsToBeat } from "../src/cues.ts";
import { ahead, JUMP_COOLDOWN_STEPS, type Dir, type Runner } from "../src/round.ts";
import { fallen, type Trails } from "../src/trails.ts";
import { CELLS_PER_SECOND, GRID_CELLS, RUNNERS } from "../src/tuning.ts";
import { dodge, movesOf, openField, playOut, Screen } from "./screen.ts";

console.log = console.warn = () => {};

// 왕복을 재는 때를 난수로 골라, 두면 돌릴 때마다 걸음과 판이 달라진다.
const steady = (t: any) => t.mock.method(Math, "random", () => 0.5);
const isFoot = ({ sound }: { sound: string }) => sound.startsWith("wall-");
const feetOf = (screen: Screen) => screen.heard.filter(isFoot).map(({ at }) => Math.floor(at));
const until = (screen: Screen, step: number) => {
  while (screen.at < step) screen.run();
};
// 달리는 쪽의 옆 가운데 맵의 가운데를 보는 쪽
const inward = ({ x, y, dir }: Runner): Dir => (dir % 2 === 0 ? (x < GRID_CELLS / 2 ? 1 : 3) : y < GRID_CELLS / 2 ? 2 : 0);
// 굳은 길에서 발걸음이 나야 할 걸음: 홀수이고, 떠나는 칸과 그 앞 칸을 땅에서 지났다.
function treadsOf(trails: Trails, id: number) {
  const path = trails.paths[id]!;
  return path.flatMap((_, k) => (k % 2 === 1 && !path[k - 1]!.air && !path[k - 2]?.air ? [k] : []));
}

test("출발을 두 번 세고, 달리기 시작하는 프레임에 출발 소리가 한 번 난다", () => {
  const screen = new Screen(1);
  // 출발할 쪽을 고르는 것은 꺾기가 아니다.
  screen.paths[0]!.ask(((screen.play.me.dir + 1) % 4) as Dir);
  while (screen.at < 2) screen.run();
  assert.deepEqual(screen.heard.map(({ sound }) => sound), ["count", "count", "start", "wall-1"]);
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

test("구경할 때는 따라가는 쪽의 뜀과 꺾기만 한 번씩 난다", () => {
  let jumps = 0, turned = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const screen = new Screen(seed, 3);
    screen.target = screen.other.id;
    playOut(screen);
    const { rises, lands } = movesOf(screen.trails, screen.target);
    assert.deepEqual([screen.count("jump"), screen.count("land")], [rises.length, lands.length], `씨앗 ${seed}`);
    const turns = screen.trails.turns(screen.other, Infinity);
    assert.equal(screen.count("turn"), turns, `씨앗 ${seed}`);
    jumps += rises.length;
    turned += turns;
  }
  assert.ok(jumps > 2 && turned > 20, `${jumps} ${turned}`);
});

test("발걸음은 화면의 걸음 1, 3, 5 …에서 난다. 뛰는 걸음에는 나고, 떠 있는 동안과 내려앉는 걸음에는 없고, 뜬 칸도 세어 박자가 밀리지 않는다", (t: any) => {
  steady(t);
  // 7에 뛰면 8~10에 떠 있고 11에 내려앉는다. 8에 뛰면 한 걸음씩 뒤다.
  for (const [rise, feet] of [[7, [1, 3, 5, 7, 13, 15]], [8, [1, 3, 5, 7, 13, 15]], [9, [1, 3, 5, 7, 9, 15]]] as const) {
    const screen = openField(2);
    until(screen, rise - 1);
    assert.ok(screen.paths[0]!.ask("jump"));
    until(screen, 16);
    assert.deepEqual(movesOf(screen.trails, screen.play.me.id), { rises: [rise], lands: [rise + 4] });
    assert.deepEqual(["jump", "land"].map((name) => Math.floor(screen.heard.find(({ sound }) => sound === name)!.at)), [rise, rise + 4]);
    assert.deepEqual(feetOf(screen), feet);
  }
});

for (const [name, follow] of [["내가 뛰는", () => {}], ["구경하는", (screen: Screen) => (screen.target = screen.other.id)]] as const) {
  test(`판이 끝날 때까지 따라가는 쪽이 딛는 홀수 걸음마다 두 파일이 번갈아 한 번씩 나고, 출발 전과 탈락한 뒤와 판이 끝난 뒤에는 없다: ${name} 판`, (t: any) => {
    steady(t);
    let jumps = 0, out = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const screen = new Screen(seed);
      follow(screen);
      const id = screen.target ?? screen.play.me.id;
      playOut(screen);
      const { trails, play: { firm: { round } } } = screen;
      // 앞서 그린 걸음의 것은 탈락을 알기 전에 이미 났을 수 있다.
      const { steps, rank } = round.runners[id]!;
      const feet = screen.heard.filter((each) => isFoot(each) && (each.at < steps + 1 || each.steps > steps)).map(({ at }) => Math.floor(at));
      assert.deepEqual(feet, treadsOf(trails, id), `씨앗 ${seed}`);
      const files = screen.heard.filter(isFoot).map(({ sound }) => sound);
      assert.deepEqual(files, files.map((_, i) => `wall-${(i % 2) + 1}`));
      jumps += movesOf(trails, id).rises.length;
      out += Number(rank! > 1 && steps + 20 < trails.steps);
    }
    assert.ok(jumps > 2 && out > 2, `${jumps} ${out}`);
  });
}

test("혼자 남아 이기면 판이 끝난 걸음 뒤로는 발걸음이 없다", (t: any) => {
  steady(t);
  const screen = openField(2);
  for (const { play } of screen.paths) {
    const { round } = play!.firm;
    for (const r of round.runners) if (r.seat === null) r.rank = 3;
    const tree = ahead(round.runners[screen.other.id]!, screen.other.dir, 3);
    round["cells"][(tree.y + 1) * (GRID_CELLS + 2) + tree.x + 1] = RUNNERS + 2;
  }
  const { trails, play } = screen;
  for (let i = 0; i < 25; i++) screen.run();
  assert.equal(play.me.rank, 1);
  assert.ok(play.next && screen.play === play && screen.at > trails.steps + 5);
  assert.deepEqual(feetOf(screen), treadsOf(trails, play.me.id));
});

test("길이 고쳐져도 같은 걸음의 발걸음이 두 번 나지 않는다", (t: any) => {
  steady(t);
  let corrections = 0, heard = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const screen = new Screen(seed);
    screen.target = screen.other.id;
    playOut(screen, () => (screen.room.delay = screen.play.firm.steps % 40 < 20 ? 2 : 6));
    const feet = feetOf(screen);
    assert.ok(feet.every((step, i) => step % 2 === 1 && !(step <= feet[i - 1]!)), `씨앗 ${seed}: ${feet}`);
    corrections += screen.trails.corrections;
    heard += feet.length;
  }
  assert.ok(corrections > 5 && heard > 40, `${corrections} ${heard}`);
});

test("한 프레임에 여러 걸음이 지나면 발걸음은 하나다", (t: any) => {
  steady(t);
  const screen = openField(2);
  let before = screen.at, most = 0, frames = 0;
  screen.each = () => {
    const odd = Math.floor((Math.floor(screen.at) + 1) / 2) - Math.floor((Math.floor(before) + 1) / 2);
    before = screen.at;
    most = Math.max(most, odd);
    frames += Number(odd > 0);
  };
  screen.heard.length = 0;
  while (screen.at < 20) {
    // 0.42초에 한 번 그린다.
    screen.hidden = true;
    for (let i = 0; i < 4; i++) screen.run();
    screen.hidden = false;
    screen.run();
  }
  assert.equal(most, 2);
  assert.equal(feetOf(screen).length, frames);
  assert.equal(new Set(feetOf(screen)).size, frames);
});

test("다른 쪽으로 옮기면 옮긴 뒤의 걸음부터 발걸음이 난다", (t: any) => {
  steady(t);
  const screen = openField(2);
  while (Math.floor(screen.at) % 2 === 1) screen.run();
  const step = Math.floor(screen.at) + 1;
  screen.heard.length = 0;
  // 홀수 걸음에 들어서는 프레임에 옮긴다.
  screen.hidden = true;
  for (let i = 0; i < 2; i++) screen.run();
  screen.hidden = false;
  screen.target = screen.other.id;
  screen.run();
  assert.ok(screen.at > step && screen.at < step + 2, `${screen.at} ${step}`);
  assert.deepEqual(feetOf(screen), []);
  until(screen, step + 3);
  screen.target = null;
  until(screen, step + 7);
  assert.deepEqual(feetOf(screen), [step + 2, step + 4, step + 6]);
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

test("따라가는 쪽의 꺾기를 조금 늦게 알면 안 때에 한 번 난다", (t: any) => {
  steady(t);
  const screen = openField(4);
  screen.target = screen.other.id;
  screen.room.delay = 6;
  const step = Math.floor(screen.at) + 1;
  assert.ok(screen.paths[1]!.ask(inward(screen.other)));
  until(screen, step + 8);
  const heard = screen.heard.filter(({ sound }) => sound === "turn");
  assert.equal(heard.length, 1);
  assert.equal(screen.trails.turns(screen.other, Infinity), 1);
  const path = screen.trails.paths[screen.target]!;
  const turned = path.findIndex((_, i) => i > 1 && path[i]!.x - path[i - 1]!.x !== path[i - 1]!.x - path[i - 2]!.x);
  assert.ok(heard[0]!.at - turned > 1, `${heard[0]!.at} ${turned}`);
});

test("박자가 멎었다 몰려오면 세 걸음 넘게 지난 남의 꺾기는 나지 않고, 그다음 꺾기와 내 꺾기는 난다", (t: any) => {
  steady(t);
  for (const mine of [true, false]) {
    const screen = openField(2);
    const [path, runner] = mine ? [screen.paths[0]!, screen.play.me] : [screen.paths[1]!, screen.other];
    if (!mine) screen.target = runner.id;
    screen.run();
    screen.frozen = true;
    const { dir } = runner;
    // 화면은 1초를 더 가고 선다. 그 뒤에 꺾어, 몰려온 박자가 화면을 옮길 때 처음 보인다.
    for (let i = 0; i < 12; i++) screen.run();
    assert.ok(path.ask(inward(runner)));
    for (let i = 0; i < 10; i++) screen.run();
    assert.equal(screen.count("turn"), 0);
    screen.frozen = false;
    for (let i = 0; i < 3; i++) screen.run();
    assert.equal(screen.trails.turns(screen.play.ahead.runners[runner.id]!, Math.floor(screen.at) - 4), 1);
    assert.equal(screen.count("turn"), Number(mine));
    assert.ok(path.ask(dir));
    for (let i = 0; i < 6; i++) screen.run();
    assert.equal(screen.count("turn"), Number(mine) + 1);
  }
});

test("다른 쪽으로 옮기면 옮기기 전에 꺾은 것은 나지 않는다. 옮긴 뒤에 알아도 같다", (t: any) => {
  steady(t);
  for (const delay of [2, 6]) {
    const screen = openField(4);
    screen.room.delay = delay;
    const [mine, theirs] = [screen.paths[0]!, screen.paths[1]!];
    // 나는 상대보다 많이 꺾었다.
    const { me } = screen.play;
    const first = me.dir;
    assert.ok(mine.ask(inward(me)) && mine.ask(first));
    until(screen, 12);
    assert.equal(screen.trails.turns(me, Infinity), 2);
    screen.heard.length = 0;
    const { dir } = screen.other;
    const step = Math.floor(screen.at) + 2;
    assert.ok(theirs.ask(inward(screen.other)));
    until(screen, step);
    const known = screen.trails.turns(screen.play.ahead.runners[screen.other.id]!, Math.floor(screen.at));
    assert.equal(known, Number(delay === 2));
    screen.target = screen.other.id;
    until(screen, step + 5);
    assert.equal(screen.trails.turns(screen.other, Infinity), 1);
    assert.equal(screen.count("turn"), 0, `지연 ${delay}`);
    assert.ok(theirs.ask(dir));
    until(screen, step + 11);
    assert.equal(screen.count("turn"), 1);
  }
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
  test(`도는 판을 받은 화면에는 지난 소리와 효과가 없고, 그 뒤의 탈락 소리와 따라가는 쪽의 발걸음, 꺾는 소리는 제때 난다. 내 탈락, 내 담의 소리는 없다: ${name}`, (t: any) => {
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
      const step = Math.floor(screen.at);
      const turns = trails.turns(round.runners[id]!, step);
      while (!round.ended) run();
      screen.run();
      const after = new Set(round.runners.filter(fallen).map((r) => r.steps + 1).filter((step) => step > from));
      assert.deepEqual(new Set(screen.heard.filter(({ sound }) => sound === "fall").map((each) => each.steps)), after, `씨앗 ${seed}`);
      assert.deepEqual([screen.count("out"), screen.count("hit")], [0, 0]);
      assert.equal(screen.count("turn"), trails.turns(round.runners[id]!, Infinity) - turns, `씨앗 ${seed}`);
      assert.deepEqual(feetOf(screen), treadsOf(trails, id).filter((each) => each > step), `씨앗 ${seed}`);
      assert.equal(screen.count("win"), Number(round.runners.some(({ rank }) => rank === 1)));
      fell += after.size;
    }
    assert.equal(rests, 0);
    // 0번 자리의 캐릭터가 달리는 중에 받은 판이 있고, 받은 뒤에 꺾은 사람이 있다.
    assert.ok(running > 1 && turned > 1, `${running} ${turned}`);
    assert.ok(fell > 8, `${fell}`);
  });
}
