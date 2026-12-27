import assert from "node:assert/strict";
import test from "node:test";
import { aiNamesOf, FirmRound, looksOf, type States } from "../src/firm.ts";
import { JUMP_COOLDOWN_STEPS, type Dir, type Move } from "../src/round.ts";
import { AI_NAMES, GRID_CELLS, RUNNERS } from "../src/tuning.ts";
import { roundByteOf, writeState, type Input, type State } from "../src/values.ts";

const HEADER = { number: 1, opensAt: 0, streak: 0, winner: 0, lines: [] };
const LONGEST_TICKS = 1000;
const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;

const at = (x: number, y: number) => (y + 1) * (GRID_CELLS + 2) + x + 1;
const value = (state: Partial<State>) => ({
  0: writeState({ roundByte: roundByteOf(HEADER.number), sent: 0, checked: 0, checksum: 0, start: null, first: 0, inputs: [], ...state }),
});

// 지형지물도 AI도 없는 골목에 자리 0부터 세운다.
function open(places: [x: number, y: number, dir: Dir][]) {
  const firm = new FirmRound(HEADER, places.map((_, seat) => seat), 7);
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
  return firm;
}
function run(firm: FirmRound, toStep: number, states: States = {}, gone: number[] = []) {
  for (let n = 0; firm.steps < toStep; n++) {
    assert.ok(n < LONGEST_TICKS);
    firm.tick(states, gone);
  }
}

test("걸음 k는 판이 열린 뒤 20 + ⌈10k / 6⌉번째 박자에 간다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const ticks: number[] = [];
  for (let n = 1; firm.steps < 30; n++) {
    assert.ok(n < LONGEST_TICKS);
    const before = firm.steps;
    firm.tick({}, []);
    if (firm.steps > before) ticks.push(n);
  }
  assert.deepEqual(ticks, Array.from({ length: 30 }, (_, i) => 20 + Math.ceil((10 * (i + 1)) / 6)));
});

test("입력은 실은 걸음에 먹고, 늦게 닿으면 닿은 뒤의 첫 걸음에 먹는다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const [first, second] = firm.round.runners as [FirmRound["round"]["runners"][number], FirmRound["round"]["runners"][number]];
  const onTime = value({ inputs: [{ step: 5, move: RIGHT }] });
  run(firm, 4, { 0: onTime });
  assert.equal(first.dir, UP);
  run(firm, 5, { 0: onTime });
  assert.deepEqual([first.dir, first.x, first.y], [RIGHT, 11, 56]);
  run(firm, 8, { 0: onTime });
  run(firm, 9, { 0: onTime, 1: value({ inputs: [{ step: 6, move: LEFT }] }) });
  assert.deepEqual([second.dir, second.x, second.y], [LEFT, 49, 52]);
  assert.deepEqual([first.x, firm.eatenBy(0), firm.eatenBy(1)], [15, 1, 1]);
});

test("입력 여덟 개가 찬 값은 걸음마다 하나씩, 떠 있는 동안은 쉬고 모두 먹고, 쿨타임이 도는 담 넘기는 먹되 아무 일도 없다", () => {
  const firm = open([[10, 40, UP], [50, 60, UP]]);
  const r = firm.round.runners[0]!;
  const moves: Move[] = [RIGHT, UP, "jump", RIGHT, UP, "jump", RIGHT, DOWN];
  const states = { 0: value({ inputs: moves.map((move): Input => ({ step: 1, move })) }) };
  const eaten: number[] = [];
  for (let k = 1; k <= 12; k++) {
    run(firm, k, states);
    eaten.push(firm.eatenBy(0));
  }
  assert.deepEqual(eaten, [1, 2, 3, 3, 3, 4, 5, 6, 7, 8, 8, 8]);
  assert.deepEqual([r.x, r.y, r.dir, r.cooldown, r.rank], [13, 37, DOWN, JUMP_COOLDOWN_STEPS - 10, null]);
});

test("달리는 쪽과 나란한 꺾기는 먹되 아무 일도 없다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  run(firm, 3, { 0: value({ inputs: [{ step: 1, move: DOWN }, { step: 2, move: UP }] }) });
  const r = firm.round.runners[0]!;
  assert.deepEqual([firm.eatenBy(0), r.dir, r.y, r.rank], [2, UP, 57, null]);
});

test("출발할 쪽과 출발 전의 담 넘기는 첫 걸음에 함께 먹는다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  run(firm, 1, { 0: value({ start: DOWN, inputs: [{ step: 1, move: "jump" }] }) });
  const r = firm.round.runners[0]!;
  assert.deepEqual([r.x, r.y, r.inAir, r.cooldown], [10, 61, true, JUMP_COOLDOWN_STEPS - 1]);
});

test("출발할 쪽은 첫 걸음까지 바꿀 수 있고, 바꾼 박자에 바로 그쪽을 본다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const r = firm.round.runners[0]!;
  const seen = [null, LEFT, DOWN, RIGHT].map((start) => {
    for (let i = 0; i < 5; i++) firm.tick({ 0: value({ start: start as Dir | null }) }, []);
    return r.dir;
  });
  assert.deepEqual([firm.steps, seen], [0, [UP, LEFT, DOWN, RIGHT]]);
  run(firm, 2, { 0: value({ start: RIGHT }) });
  run(firm, 3, { 0: value({ start: UP }) });
  assert.deepEqual([r.x, r.y], [13, 60]);
});

test("다른 판의 값과 틀린 값은 읽지 않는다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  const inputs: Input[] = [{ step: 1, move: RIGHT }];
  run(firm, 3, { 0: value({ roundByte: roundByteOf(2), start: LEFT, inputs }), 1: { 0: "RIGHT" } });
  assert.deepEqual(firm.round.runners.slice(0, 2).map((r) => [r.dir, r.y]), [[UP, 57], [UP, 57]]);
});

test("나간 사람은 다음 걸음에 탈락하고, 끝난 판은 박자가 더 와도 그대로다", () => {
  const firm = open([[10, 60, UP], [50, 60, UP]]);
  run(firm, 3);
  run(firm, 4, {}, [1]);
  assert.deepEqual(firm.round.runners.slice(0, 2).map((r) => [r.rank, r.y]), [[1, 56], [2, 57]]);
  const sum = firm.round.checksum();
  for (let i = 0; i < 10; i++) firm.tick({}, [1]);
  assert.deepEqual([firm.steps, firm.round.checksum()], [4, sum]);
});

test("입력의 번호가 255에서 0으로 넘어가도 하나도 잃지 않는다", () => {
  // 걸음마다 입력 하나씩, 골목의 위쪽 반과 아래쪽 반을 한 줄씩 오가며 300걸음을 간다.
  const weave = (k: number): Dir => (k % GRID_CELLS === 0 ? DOWN : Math.floor(k / GRID_CELLS) % 2 === 0 ? RIGHT : LEFT);
  const places: [number, number, Dir][] = [[0, 0, RIGHT], [0, 40, RIGHT]];
  const firm = open(places);
  const direct = open(places).round;
  for (let n = 0; firm.steps < 300; n++) {
    assert.ok(n < LONGEST_TICKS);
    // 값에는 먹지 않은 것부터 여덟 개가 실린다.
    const first = firm.eatenBy(0);
    const inputs = Array.from({ length: 8 }, (_, i) => ({ step: first + i + 1, move: weave(first + i + 1) }));
    const before = firm.steps;
    firm.tick({ 0: value({ first: first & 255, inputs }), 1: value({ first: first & 255, inputs }) }, []);
    if (firm.steps === before) continue;
    const move = weave(firm.steps);
    direct.step([move, move], []);
    assert.equal(firm.round.checksum(), direct.checksum());
  }
  assert.deepEqual([firm.eatenBy(0), firm.eatenBy(1), firm.round.ended], [300, 300, false]);
});

test("한 판의 열은 생김새가 모두 다르고, 사람의 것은 함께 선 사람과 상관없이 자리마다 같다", () => {
  const all = Array.from({ length: RUNNERS }, (_, i) => i);
  for (const seats of [[0], [2, 5, 9], [9, 0, 4], all]) {
    const looks = looksOf(7, seats);
    assert.deepEqual([...looks].sort((a, b) => a - b), all);
    assert.deepEqual(looks.slice(0, seats.length), [...seats].sort((a, b) => a - b).map((seat) => looksOf(7, all)[seat]));
    assert.deepEqual(new FirmRound(HEADER, seats, 7).round.runners.map((r) => r.look), looks);
  }
});

test("AI의 이름은 풀에서 겹치지 않게 뽑고, 판 번호와 방의 씨앗마다 다르다", () => {
  assert.equal(new Set(AI_NAMES).size, 30);
  assert.deepEqual([...aiNamesOf(7, 1)].sort(), [...AI_NAMES].sort());
  assert.deepEqual(aiNamesOf(7, 1), aiNamesOf(7, 1));
  for (const other of [aiNamesOf(7, 2), aiNamesOf(8, 1)]) assert.notDeepEqual(aiNamesOf(7, 1).slice(0, 9), other.slice(0, 9));
});
