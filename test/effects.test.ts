import assert from "node:assert/strict";
import test from "node:test";
import { Effects, shaken, stillUp } from "../src/effects.ts";
import { causeOf } from "../src/news.ts";
import { ahead, Round } from "../src/round.ts";
import { fallen, Trails, type Spot } from "../src/trails.ts";
import { CELLS_PER_SECOND, GRID_CELLS, JUMP_AIR_CELLS, RUNNERS, SHAKE_CELLS, SHAKE_SECONDS } from "../src/tuning.ts";
import { movesOf, openField, playOut, Screen } from "./screen.ts";

console.log = console.warn = () => {};

const FPS = 15;
const FRAMES = { crash: 6, jump: 3, land: 4 };
const TREE = RUNNERS + 2;

interface Seen extends Spot { frame: number; at: number; raised: boolean }

// 프레임마다 보이는 효과를 쪽과 종류마다 모은다. 한 번 돌면 장이 이어지는 묶음 하나다.
function watch(screen: Screen) {
  const seen: Record<string, Seen[][]> = {};
  const showing = new Set<string>();
  screen.each = () => {
    const { effects: { outs, dusts }, at, now } = screen;
    const note = (key: string, kind: keyof typeof FRAMES, seconds: number, { x, y }: Spot, raised: boolean) => {
      const frame = Math.floor(seconds * FPS);
      if (frame >= FRAMES[kind]) return showing.delete(key);
      assert.ok(frame >= 0, `${key} ${frame}`);
      const runs = (seen[key] ??= []);
      if (!showing.has(key)) runs.push([]);
      showing.add(key);
      runs.at(-1)!.push({ frame, x, y, at, raised });
    };
    for (const { r, crashed, since } of outs) if (crashed) note(`crash ${r.id}`, "crash", now / 1000 - since, r, false);
    for (const { id, move, there, since, raised, x, y } of dusts) {
      if (there) note(`${move} ${id}`, move, (at - since) / CELLS_PER_SECOND, { x, y }, raised);
      else showing.delete(`${move} ${id}`);
    }
  };
  return seen;
}

const block = (screen: Screen, { x, y }: Spot, by = TREE) => {
  for (const { play } of screen.paths) play!.firm.round["cells"][(y + 1) * (GRID_CELLS + 2) + x + 1] = by;
};

test("부딪힌 탈락마다 멈춘 칸에 효과가 한 번 끝까지 보이고 사라진다", () => {
  const causes = new Set<string>();
  for (let seed = 1; seed <= 8; seed++) {
    const screen = new Screen(seed, 3);
    const seen = watch(screen);
    playOut(screen);
    const { round } = screen.play.firm;
    const out = round.runners.filter(fallen);
    for (const r of out) {
      const cause = causeOf(round, r, false);
      causes.add(typeof cause === "string" ? cause : "wall");
      const runs = seen[`crash ${r.id}`]!;
      assert.equal(runs.length, 1, `씨앗 ${seed} ${r.id}`);
      assert.deepEqual([...new Set(runs[0]!.map(({ frame }) => frame))], [0, 1, 2, 3, 4, 5]);
      const { x, y } = screen.trails.paths[r.id]!.at(-1)!;
      assert.ok(runs[0]!.every((each) => each.x === x && each.y === y));
    }
    assert.equal(Object.keys(seen).filter((key) => key.startsWith("crash")).length, out.length);
  }
  for (const cause of ["wall", "faded", "tree", "edge"]) assert.ok(causes.has(cause), cause);
});

test("담을 넘을 때마다 뛴 칸과 내린 칸에 담이 서는 걸음부터 한 번씩 보인다", () => {
  let jumps = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const screen = new Screen(seed, 3);
    const seen = watch(screen);
    playOut(screen);
    for (const path of screen.trails.paths.keys()) {
      const { rises, lands } = movesOf(screen.trails, path);
      jumps += rises.length;
      for (const [move, steps] of [["jump", rises], ["land", lands]] as const) {
        const runs = seen[`${move} ${path}`] ?? [];
        if (path === screen.other.id && runs.length < steps.length) continue;
        assert.equal(runs.length, steps.length, `씨앗 ${seed} ${move} ${path}`);
        runs.forEach((run, i) => {
          const { x, y } = screen.trails.paths[path]![steps[i]! - 1]!;
          const frames = [...new Set(run.map(({ frame }) => frame))];
          // 다른 사람의 뜀은 늦게 닿아 앞의 장을 건너뛸 수 있다.
          const skipped = path === screen.other.id ? frames[0]! : 0;
          assert.deepEqual(frames, [0, 1, 2, 3].slice(skipped, FRAMES[move]));
          assert.ok(run.every((each) => each.x === x && each.y === y));
          if (skipped === 0) assert.equal(Math.floor(run[0]!.at), steps[i]);
        });
      }
    }
  }
  assert.ok(jumps > 20, `${jumps}`);
});

test("먼지의 높이는 첫 장에서 정하고, 도는 동안 아래 칸이 바뀌어도 그대로다", () => {
  const screen = openField(2);
  const seen = watch(screen);
  const { me } = screen.play;
  // 뛰는 순간의 첫 장에만 아래 칸에 담이 서 있다.
  screen.covers = () => seen[`jump ${me.id}`] === undefined;
  assert.ok(screen.paths[0]!.ask("jump"));
  while (screen.play.firm.steps < 20) screen.run();
  const raised = (move: string) => new Set(seen[`${move} ${me.id}`]![0]!.map((each) => each.raised));
  assert.deepEqual([raised("jump"), raised("land")], [new Set([true]), new Set([false])]);
});

test("내 담 넘기가 늦게 먹어 길이 고쳐져도 먼지는 한 번만 돌고 새 칸으로 옮겨 간다", () => {
  const screen = openField(2);
  const seen = watch(screen);
  const { me } = screen.play;
  screen.room.delay = 14;
  assert.ok(screen.paths[0]!.ask("jump"));
  while (screen.play.firm.steps < 24) screen.run();
  const { rises: [rise] } = movesOf(screen.trails, me.id);
  assert.ok(rise! - seen[`jump ${me.id}`]![0]![0]!.at > 5);
  for (const move of ["jump", "land"] as const) {
    const runs = seen[`${move} ${me.id}`]!;
    assert.equal(runs.length, 1, move);
    const frames = runs[0]!.map(({ frame }) => frame);
    assert.deepEqual(frames, [...frames].sort((a, b) => a - b), move);
    // 보이는 동안 늘 그때의 길에서 뛴 칸에 있다. 곧게 달려 한 걸음에 한 칸이다.
    const start = screen.trails.paths[me.id]![0]!;
    for (const { x, y, at } of runs[0]!) assert.ok(at - (Math.abs(x - start.x) + Math.abs(y - start.y)) < 3, `${at}`);
  }
});

test("남의 뜀을 늦게 알면 늦은 만큼 건너뛴 장부터 보이고, 다 지났으면 보이지 않는다", () => {
  const everyone = Array.from({ length: RUNNERS }, (_, id) => id);
  const firstFrames = [0, 0.5, 0.9, 1.3].map((late) => {
    const round = new Round(1, everyone);
    const trails = new Trails(round, 0);
    const effects = new Effects(trails);
    const at = 1 + late;
    // 뛴 것을 모르는 채 곧게 그리던 화면에, 첫 걸음에 뛴 굳은 판이 늦게 온다.
    const guessed = round.copy();
    for (let i = 0; i < 2; i++) {
      guessed.step([], []);
      trails.extend(guessed);
    }
    effects.look(at, 0, true, () => false);
    const jump = effects.dusts.find(({ id, move }) => id === 1 && move === "jump")!;
    assert.equal(jump.there, false);
    round.step(everyone.map((id) => (id === 1 ? "jump" : undefined)), []);
    trails.settle(round);
    trails.extend(round);
    effects.look(at, 0, true, () => false);
    assert.equal(jump.there, true);
    return Math.floor(((at - jump.since) / CELLS_PER_SECOND) * FPS);
  });
  assert.deepEqual(firstFrames, [0, 1, 2, FRAMES.jump]);
});

test("방에서 나간 사람에게는 부딪힘 효과가 없다", () => {
  const screen = openField(2);
  const seen = watch(screen);
  const { other } = screen;
  screen.room.leave(1);
  while (!fallen(other)) screen.run();
  for (let i = 0; i < 6; i++) screen.run();
  assert.deepEqual(screen.effects.outs.map(({ r, crashed }) => [r.id, crashed]), [[other.id, false]]);
  assert.equal(seen[`crash ${other.id}`], undefined);
});

for (const [name, known] of [["미리 안 탈락", true], ["내려앉는 것을 그리다 안 탈락", false]] as const) {
  test(`뜬 채로 탈락하면 몸이 떠 있던 높이에서 내려오고 착지 효과가 없다: ${name}`, () => {
    const screen = openField(2);
    const seen = watch(screen);
    const { me } = screen.play;
    assert.ok(screen.paths[0]!.ask("jump"));
    while (movesOf(screen.trails, me.id).rises.length === 0) screen.run();
    const [rise] = movesOf(screen.trails, me.id).rises;
    const landing = ahead(screen.trails.paths[me.id]![rise! - 1]!, me.dir, JUMP_AIR_CELLS + 1);
    if (known) block(screen, landing);
    const heights: number[] = [];
    const note = screen.each;
    screen.each = () => {
      note();
      // 굳은 판이 내려앉기 바로 앞에 막는다.
      if (!known && screen.play.firm.steps === rise! + JUMP_AIR_CELLS - 1) block(screen, landing);
      const out = screen.effects.outs.find(({ r }) => r === me);
      heights.push(out ? stillUp(out, screen.now / 1000 - out.since) : screen.trails.place(me.id, screen.at).up);
    };
    while (!fallen(me)) screen.run();
    const from = heights.length - 5;
    for (let i = 0; i < 5; i++) screen.run();
    const falling = heights.slice(from);
    assert.ok(known ? falling[0] === 1 : falling[0]! > 0.2, `${falling}`);
    for (let i = 1; i < falling.length; i++) {
      const drop = falling[i - 1]! - falling[i]!;
      assert.ok(drop >= 0 && drop < 0.25, `${i}: ${falling}`);
    }
    assert.equal(falling.at(-1), 0);
    assert.equal(seen[`crash ${me.id}`]!.length, 1);
    if (known) assert.equal(seen[`land ${me.id}`], undefined);
  });
}

for (const [name, frozen, perFrame] of [["박자는 그대로 온 탭", false, 1], ["한꺼번에 몰려온 탭", true, Infinity], ["여러 프레임에 나뉘어 온 탭", true, 20]] as const) {
  test(`가렸다 열어도 지난 효과가 보이지 않고, 몸은 이미 내려와 있다: ${name}`, () => {
    const screen = new Screen(1);
    while (screen.play.firm.steps < 12) screen.run();
    const before = screen.effects.outs.length;
    screen.hidden = true;
    screen.frozen = frozen;
    for (let i = 0; i < 300; i++) screen.run();
    const seen = watch(screen);
    screen.comeBack(perFrame);
    screen.run();
    assert.ok(screen.effects.outs.length > before + 1);
    assert.deepEqual(seen, {});
    for (const out of screen.effects.outs) assert.equal(stillUp(out, screen.now / 1000 - out.since), 0);
  });
}

test("화면의 흔들림은 부딪힌 쪽으로 두 번 오가며 SHAKE_SECONDS 안에 잦아든다", () => {
  const peaks = [1, 3, 5, 7].map((eighth) => shaken((eighth / 8) * SHAKE_SECONDS));
  assert.deepEqual(peaks.map(Math.sign), [1, -1, 1, -1]);
  const sizes = [SHAKE_CELLS, ...peaks.map(Math.abs)];
  for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i]! < sizes[i - 1]!, `${sizes}`);
  // 지난 것으로 친 탈락은 since가 -Infinity다.
  for (const seconds of [0, SHAKE_SECONDS, 1, Infinity]) assert.ok(shaken(seconds) === 0, `${seconds}`);
});

test("판이 바뀐 뒤에 돌아와도 새 판의 지난 효과가 보이지 않고, 그 뒤의 효과는 보인다", () => {
  const screen = new Screen(1);
  while (screen.play.firm.steps < 12) screen.run();
  const { number } = screen.play;
  const theirs = screen.paths[1]!;
  screen.hidden = screen.frozen = true;
  while (theirs.play?.number === number || !theirs.play || theirs.play.firm.steps < 60) screen.run();
  let seen = watch(screen);
  screen.comeBack(Infinity);
  for (let i = 0; i < 4; i++) screen.run();
  assert.notEqual(screen.play.number, number);
  assert.deepEqual(seen, {});
  for (let i = 0; i < 2; i++) screen.run();
  const before = screen.effects.outs.length;
  seen = watch(screen);
  while (!screen.play.next) screen.run();
  for (let i = 0; i < 5; i++) screen.run();
  assert.ok(screen.effects.outs.length > before + 1);
  assert.equal(Object.keys(seen).filter((key) => key.startsWith("crash")).length, screen.effects.outs.length - before);
});
