import assert from "node:assert/strict";
import test from "node:test";
import { aheadOf } from "../src/ahead.ts";
import { FirmRound } from "../src/firm.ts";
import type { Dir, Round } from "../src/round.ts";
import { Trails } from "../src/trails.ts";
import { GRID_CELLS, RUNNERS } from "../src/tuning.ts";
import type { Input } from "../src/values.ts";

const UP = 0, RIGHT = 1, DOWN = 2;
const LONGEST_TICKS = 1000;
const at = (x: number, y: number) => (y + 1) * (GRID_CELLS + 2) + x + 1;

// 지형지물도 AI도 없는 골목에 자리 0부터 세우고, 굳은 판을 toStep걸음까지 곧게 민다.
function open(places: [x: number, y: number, dir: Dir][], toStep = 0) {
  const firm = new FirmRound({ number: 1, opensAt: 0, streak: 0, winner: 0, lines: [] }, places.map((_, seat) => seat), 7);
  const { round } = firm;
  for (let y = 0; y < GRID_CELLS; y++) for (let x = 0; x < GRID_CELLS; x++) round["cells"][at(x, y)] = 0;
  for (const r of round.runners) {
    const place = places[r.id];
    if (!place) {
      r.rank = RUNNERS;
      continue;
    }
    [r.x, r.y, r.dir] = place;
    round["cells"][at(r.x, r.y)] = r.id + 1;
  }
  run(firm, toStep);
  return firm;
}
function run(firm: FirmRound, toStep: number) {
  for (let n = 0; firm.steps < toStep; n++) {
    assert.ok(n < LONGEST_TICKS);
    firm.tick({}, []);
  }
}
// 앞선 판의 걸음마다 자리 0의 칸
function foresee(firm: FirmRound, upToStep: number, inputs: Input[], starts: Record<number, Dir> = {}) {
  const cells: number[][] = [];
  const pending = { starts, inputs: { 0: inputs } };
  const round = aheadOf(firm, upToStep, pending, ({ runners }) => cells.push([runners[0]!.x, runners[0]!.y]));
  return { round, cells, left: pending.inputs[0]! };
}

test("앞선 판은 먹지 않은 입력을 실은 걸음에 먹고, 굳은 판은 그대로 둔다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]], 2);
  const sum = firm.round.checksum();
  const { cells, left, round } = foresee(firm, 5, [{ step: 4, move: RIGHT }, { step: 9, move: UP }]);
  assert.deepEqual(cells, [[10, 57], [11, 57], [12, 57]]);
  assert.deepEqual([left, round.runners[0]!.dir], [[{ step: 9, move: UP }], RIGHT]);
  assert.deepEqual([firm.steps, firm.round.checksum()], [2, sum]);
  // 굳은 판이 화면보다 앞서면 사본일 뿐이다.
  assert.deepEqual(foresee(firm, 1, []).cells, []);
});

test("고른 쪽은 첫 걸음 앞에서만 앞선 판에 먹는다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  assert.equal(foresee(firm, 0, [], { 0: DOWN }).round.runners[0]!.dir, DOWN);
  assert.deepEqual(foresee(firm, 1, [{ step: 1, move: "jump" }], { 0: RIGHT }).cells, [[11, 60]]);
  run(firm, 1);
  assert.deepEqual(foresee(firm, 2, [], { 0: RIGHT }).cells, [[10, 58]]);
});

// 화면의 걸음 at에서 앞선 판을 다시 만든다.
function draw(trails: Trails, firm: FirmRound, screen: number, inputs: Input[][] = [], jumped = false) {
  trails.forget();
  const passed = (round: Round) => trails.extend(round);
  aheadOf(firm, Math.floor(screen), { starts: {}, inputs: { ...inputs.map((each) => [...each]) } }, passed);
  trails.correct(screen, jumped);
}
const place = (trails: Trails, id: number, screen: number) => {
  const { x, y } = trails.place(id, screen);
  return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
};

test("걸음이 넘어가고 굳은 판이 따라와도 곧게 가는 자리는 고르다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  for (let i = 1; i <= 100; i++) {
    const screen = i / 10;
    if (i % 10 === 5 && screen > 3) {
      run(firm, firm.steps + 1);
      trails.settle(firm.round);
    }
    draw(trails, firm, screen);
    assert.deepEqual(place(trails, 0, screen), [10, Math.min(60 - (Math.round((screen - 1) * 10) / 10), 60)]);
  }
  assert.equal(trails.corrections, 0);
});

test("남이 꺾은 것이 늦게 닿으면 한 걸음에 걸쳐 새 자리로 옮기고 한 번 센다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  draw(trails, firm, 4.5);
  assert.deepEqual(place(trails, 1, 4.5), [50, 56.5]);
  // 걸음 4에 오른쪽으로 꺾었다: (50, 57) 다음이 (51, 57)이다.
  const turned: Input[][] = [[], [{ step: 4, move: RIGHT }]];
  draw(trails, firm, 4.5, turned);
  assert.deepEqual(place(trails, 1, 4.5), [50, 56.5]);
  assert.deepEqual(place(trails, 1, 4.75), [50.375, 56.625]);
  draw(trails, firm, 5, turned);
  assert.deepEqual(place(trails, 1, 5), [50.75, 56.75]);
  assert.deepEqual(place(trails, 1, 5.5), [51.5, 57]);
  assert.deepEqual([trails.corrections, place(trails, 0, 5.5)], [1, [10, 55.5]]);
});

test("옮겨 그리는 도중에 또 고쳐져도 자리가 건너뛰지 않고, 내가 고쳐진 것은 세지 않는다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  const turn = (step: number): Input[] => [{ step, move: RIGHT }];
  draw(trails, firm, 4.5);
  draw(trails, firm, 4.5, [turn(4), turn(4)]);
  const before = [place(trails, 0, 4.7), place(trails, 1, 4.7)];
  draw(trails, firm, 4.7, [turn(3), turn(3)]);
  assert.deepEqual([place(trails, 0, 4.7), place(trails, 1, 4.7)], before);
  draw(trails, firm, 5.7, [turn(3), turn(3)]);
  assert.deepEqual([place(trails, 1, 5.7), trails.corrections], [[52.7, 58], 2]);
});

test("뜨고 내려앉는 높이와 자리는 잘게 나눠 보아도 한 번에 튀지 않는다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  // 걸음 3에 뛰어 셋을 떠서 가고, 걸음 6에 오른쪽으로 꺾어 내려앉는다.
  const inputs: Input[][] = [[{ step: 3, move: "jump" }, { step: 6, move: RIGHT }]];
  const heights: number[] = [];
  let before = trails.place(0, 1);
  for (let i = 100; i <= 800; i++) {
    draw(trails, firm, i / 100, inputs);
    const now = trails.place(0, i / 100);
    // 높이는 뜨기 시작할 때 가장 빨라, 한 걸음의 100분의 1에 2%쯤 바뀐다.
    assert.ok(Math.abs(now.up - before.up) < 0.021, `높이 ${i / 100}`);
    assert.ok(Math.hypot(now.x - before.x, now.y - before.y) < 0.011, `자리 ${i / 100}`);
    if (i % 50 === 0) heights.push(Math.round(now.up * 1000) / 1000);
    before = now;
  }
  assert.deepEqual(heights, [0, 0, 0, 0, 0, 0.75, 1, 1, 1, 1, 1, 0.75, 0, 0, 0]);
});

test("남이 뛴 것이 늦게 닿아도 높이가 튀지 않고 한 걸음에 걸쳐 오른다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  draw(trails, firm, 4.5);
  const jumped: Input[][] = [[], [{ step: 4, move: "jump" }]];
  draw(trails, firm, 4.5, jumped);
  assert.deepEqual([trails.place(1, 4.5).up, trails.place(1, 5.5).up], [0, 1]);
  draw(trails, firm, 4.5, jumped, true);
  assert.equal(trails.place(1, 4.5).up, 0.75);
});

test("판이 끝난 걸음 뒤로는 앞선 판도 가지 않는다", () => {
  const firm = open([[10, 2, UP], [50, 60, UP]]);
  // 자리 0이 걸음 3에 벽에 부딪혀 판이 끝난다.
  assert.equal(foresee(firm, 9, []).cells.length, 3);
});

test("가렸다 열면 옮겨 그리지 않고 새 자리에 바로 선다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  draw(trails, firm, 4.5);
  draw(trails, firm, 4.5, [[], [{ step: 1, move: RIGHT }]], true);
  assert.deepEqual([place(trails, 1, 4.5), trails.corrections], [[53.5, 60], 0]);
});

test("앞선 판에서 부딪히면 그 칸 앞에 서고, 굳은 판에서는 아직 살아 있다", () => {
  const firm = open([[10, 2, UP], [50, 60, UP], [30, 60, UP]]);
  const trails = new Trails(firm.round, 0);
  draw(trails, firm, 3);
  assert.deepEqual([place(trails, 0, 2.5), place(trails, 0, 3)], [[10, 0.5], [10, 0]]);
  draw(trails, firm, 4.5);
  assert.deepEqual([place(trails, 0, 4.5), firm.round.runners[0]!.rank], [[10, 0], null]);
});
