import assert from "node:assert/strict";
import test from "node:test";
import { RoundPath } from "../src/path.ts";
import { ahead, type Dir, type Move } from "../src/round.ts";
import { GRID_CELLS } from "../src/tuning.ts";
import { readState, roundByteOf } from "../src/values.ts";
import { FakeRoom, Window, type Bundle } from "./fake-room.ts";

const OPENS_AT = 100;
const LONGEST_TICKS = 5000;

console.log = () => {};

// 네 칸 앞이 막히면 더 멀리 빈 쪽으로 꺾고, 꺾을 곳이 없으면 넘는 사람. 입력이 늦게 먹으므로 미리 누른다.
function dodge(path: RoundPath): Move | null {
  const { me } = path;
  const { round } = path.firm!;
  const openCells = (dir: Dir) => {
    let n = 0;
    for (let p = ahead(me, dir); round["cells"][(p.y + 1) * (GRID_CELLS + 2) + p.x + 1] === 0; p = ahead(p, dir)) n++;
    return n;
  };
  if (openCells(me.dir) > 4) return null;
  const sides = [1, 3].map((turn) => ((me.dir + turn) % 4) as Dir).sort((a, b) => openCells(b) - openCells(a));
  return openCells(sides[0]!) > 0 ? sides[0]! : "jump";
}

// bursts[자리]: 그 창이 묶음을 몇 개씩 모았다 한꺼번에 받는가
function play(room: FakeRoom, bursts: number[]) {
  const paths = room.windows.map((window) => new RoundPath(window));
  const sums: number[][] = paths.map(() => []);
  const waiting: Bundle[][] = paths.map(() => []);
  while (!paths.every((path) => path.firm?.round.ended)) {
    assert.ok(room.now < LONGEST_TICKS);
    const bundle = room.close();
    paths.forEach((path, i) => {
      waiting[i]!.push(bundle);
      if (waiting[i]!.length < bursts[i]!) return;
      for (const each of waiting[i]!.splice(0)) hear(path, room.windows[i]!, each, sums[i]!);
      if (path.firm && !path.firm.round.ended) {
        const move = dodge(path);
        if (move !== null) path.ask(move);
      }
    });
  }
  return { paths, sums };
}
function hear(path: RoundPath, window: Window, bundle: Bundle, sums: number[]) {
  const before = path.firm?.steps ?? 0;
  window.receive(bundle);
  if (path.firm && path.firm.steps > before) sums.push(path.firm.round.checksum());
}

function runTo(room: FakeRoom, paths: RoundPath[], step: number) {
  while ((paths[0]!.firm?.steps ?? -1) < step) {
    assert.ok(room.now < LONGEST_TICKS);
    const bundle = room.close();
    for (const window of room.windows) window.receive(bundle);
  }
}

test("사람 셋이 뛴 판은 창마다, 그리고 방이 내보낸 묶음만으로 다시 계산해도 걸음마다 합이 같다", () => {
  const room = new FakeRoom(3);
  const { paths, sums } = play(room, [1, 1, 1]);
  assert.ok(sums[0]!.length > 100);
  assert.ok(paths[0]!.firm!.eatenBy(0) + paths[0]!.firm!.eatenBy(1) + paths[0]!.firm!.eatenBy(2) > 20);
  assert.deepEqual(sums[1], sums[0]);
  assert.deepEqual(sums[2], sums[0]);

  const window = new Window(1, 0, [0, 1, 2], {}, null);
  const path = new RoundPath(window);
  const again: number[] = [];
  for (const bundle of room.log) hear(path, window, bundle, again);
  assert.deepEqual(again, sums[0]);
});

test("묶음을 하나씩 받는 창과 몰아서 받는 창이 같은 판을 본다", () => {
  const { sums } = play(new FakeRoom(4), [1, 7, 40, 150]);
  assert.ok(sums[0]!.length > 100);
  for (const each of sums.slice(1)) assert.deepEqual(each, sums[0]);
});

test("박자 번호가 65535에서 0으로 넘어가도 같은 판이다", () => {
  const { sums } = play(new FakeRoom(2), [1, 1]);
  // 판이 열리기 전에, 여는 박자가 넘어간 바로 뒤에, 달리는 중에 넘어간다.
  for (const firstTick of [65500, 65536 - OPENS_AT, 65300]) {
    const room = new FakeRoom(2, { firstTick });
    assert.deepEqual(play(room, [1, 1]).sums, sums);
    assert.ok(room.log.some((bundle) => bundle.tick === 0));
  }
});

test("한 박자에 상태 값이 여러 번 덮여도 누른 것을 모두 먹는다", () => {
  const room = new FakeRoom(2);
  const paths = room.windows.map((window) => new RoundPath(window));
  runTo(room, paths, 1);
  const { dir } = paths[0]!.me;
  const turn = ((dir + 1) % 4) as Dir;
  const sent = room.sent.length;
  for (const move of [turn, "jump", dir] as Move[]) paths[0]!.ask(move);
  assert.equal(room.sent.length - sent, 3);
  const seen: (string | number)[][] = [];
  for (let step = 2; step <= 9; step++) {
    runTo(room, paths, step);
    const mine = paths[1]!.firm!.round.runners[0]!;
    seen.push([paths[1]!.firm!.steps, paths[1]!.firm!.eatenBy(0), mine.dir, mine.jumps]);
  }
  // 걸음 2에 꺾고, 3에 넘고, 떠 있다 6에 되꺾는다.
  assert.deepEqual(seen, [[2, 1, turn, 3], [3, 2, turn, 2], [4, 2, turn, 2], [5, 2, turn, 2], [6, 3, dir, 2], [7, 3, dir, 2], [8, 3, dir, 2], [9, 3, dir, 2]]);
});

// 누른 뒤 방에 실린 입력의 걸음. 받지 않아 보내지 않았으면 null
function press(room: FakeRoom, path: RoundPath, move: Move) {
  const before = room.sent.length;
  path.ask(move);
  return room.sent.length === before ? null : readState(room.sent.at(-1)!.value)!.inputs.map((input) => input.step);
}

test("달리는 쪽, 그 반대쪽, 셋째 꺾기는 받지 않고, 받은 꺾기는 다음 걸음부터 하나씩 싣는다", () => {
  const room = new FakeRoom(1);
  const paths = room.windows.map((window) => new RoundPath(window));
  runTo(room, paths, 1);
  const { dir } = paths[0]!.me;
  const turns = [0, 2, 1, 1, 3, 2, 3].map((turn) => ((dir + turn) % 4) as Dir);
  assert.deepEqual(turns.map((turn) => press(room, paths[0]!, turn)), [null, null, [2], null, null, [2, 3], null]);
});

test("담 넘기 뒤에 누른 꺾기는 뜨기 전에 눌렀든 떠서 눌렀든 내려앉는 걸음을 싣는다", () => {
  const room = new FakeRoom(2);
  const paths = room.windows.map((window) => new RoundPath(window));
  runTo(room, paths, 1);
  const turns = paths.map((path) => ((path.me.dir + 1) % 4) as Dir);
  assert.deepEqual(paths.map((path) => press(room, path, "jump")), [[2], [2]]);
  assert.deepEqual(press(room, paths[0]!, turns[0]!), [2, 5]);
  runTo(room, paths, 2);
  assert.ok(paths[1]!.me.inAir);
  assert.deepEqual(press(room, paths[1]!, turns[1]!), [5]);
});

test("판이 열린 박자에 모두 새 값을 쓰고, 열리기 전에 나간 사람의 자리에 앉은 사람도 뛴다", () => {
  const room = new FakeRoom(3);
  const paths = room.windows.map((window) => new RoundPath(window));
  room.leave(1);
  const left = room.close();
  for (const window of room.windows) {
    window.receive(left);
    window.players.push({ seat: 1 });
  }
  runTo(room, paths, 0);
  assert.deepEqual(room.sent.map(({ seat, value }) => [seat, readState(value)!.roundByte]), [0, 1, 2].map((seat) => [seat, roundByteOf(1)]));
  runTo(room, paths, 1);
  assert.deepEqual(paths[0]!.firm!.round.runners.slice(0, 3).map((r) => [r.seat, r.rank]), [[0, null], [1, null], [2, null]]);
});

test("여는 박자에 방에 있는 사람이 서고, 판이 열린 뒤에 온 창은 서지 못한다", () => {
  const room = new FakeRoom(3);
  const paths = room.windows.map((window) => new RoundPath(window));
  room.leave(1);
  runTo(room, paths, 0);
  assert.equal(room.now, OPENS_AT);
  assert.deepEqual(paths[0]!.firm!.round.runners.slice(0, 3).map((r) => r.seat), [0, 2, null]);
  const enter = (syncTick: number) => new RoundPath(new Window(1, syncTick, [0, 1, 2], room.windows[0]!.shared, null)).late;
  assert.deepEqual([enter(OPENS_AT - 1), enter(OPENS_AT)], [false, true]);
});

test("달리다 나간 사람은 다음 걸음에 모든 창에서 탈락한다", () => {
  const room = new FakeRoom(3);
  const paths = room.windows.map((window) => new RoundPath(window));
  runTo(room, paths, 3);
  room.leave(1);
  runTo(room, paths, 4);
  for (const i of [0, 2]) assert.deepEqual(paths[i]!.firm!.round.runners.slice(0, 3).map((r) => r.rank), [null, 10, null]);
});
