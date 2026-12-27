import assert from "node:assert/strict";
import test from "node:test";
import { JUMP_COOLDOWN_STEPS, Round, type Dir, type Move } from "../src/round.ts";
import { GRID_CELLS, JUMP_COOLDOWN_SECONDS, POINTS_FOR_FIRST, POINTS_PER_CRASH, RUNNERS } from "../src/tuning.ts";

type Runner = Round["runners"][number];
type Moves = (Move | undefined)[];

const UP = 0, RIGHT = 1, LEFT = 3;
const WALL = RUNNERS; // 이미 탈락한 맨 뒤 차례의 담
const EVERYONE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const at = (x: number, y: number) => (y + 1) * (GRID_CELLS + 2) + x + 1;
const cell = (round: Round, x: number, y: number) => round["cells"][at(x, y)];
const alive = (round: Round) => round.runners.filter((r) => r.rank === null);

// 지형지물이 없는 골목에 앞 차례부터 세운다. 세우지 않은 쪽은 이미 탈락한 것으로 둔다.
function arrange(seats: number[], places: [x: number, y: number, dir: Dir][], walls: [x: number, y: number][] = []) {
  const round = new Round(1, seats);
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
  for (const [x, y] of walls) round["cells"][at(x, y)] = WALL;
  return round;
}

// 벽 앞에서야 꺾고, 꺾을 곳이 없으면 넘는 사람
function dodge(round: Round, r: Runner): Move {
  const steps = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
  const open = (dir: number) => cell(round, r.x + steps[dir]![0], r.y + steps[dir]![1]) === 0;
  for (const turn of [0, 1, 3]) if (open((r.dir + turn) % 4)) return ((r.dir + turn) % 4) as Dir;
  return "jump";
}
function dodgeAll(round: Round) {
  const moves: Moves = [];
  for (const r of alive(round)) if (r.seat !== null) moves[r.seat] = dodge(round, r);
  return moves;
}
function play(seed: number, seats: number[]) {
  const round = new Round(seed, seats);
  const log: Moves[] = [];
  const sums = [round.checksum()];
  while (!round.ended) {
    log.push(dodgeAll(round));
    round.step(log[log.length - 1]!, []);
    sums.push(round.checksum());
  }
  return { round, log, sums };
}
function replay(seed: number, seats: number[], log: Moves[]) {
  const round = new Round(seed, seats);
  return [round.checksum(), ...log.map((moves) => (round.step(moves, []), round.checksum()))];
}

test("같은 씨앗과 같은 입력이면 걸음마다 합이 같다", () => {
  for (const seed of [1, 2, 3]) {
    const { log, sums } = play(seed, [0, 4]);
    assert.ok(log.length > 100);
    assert.deepEqual(replay(seed, [0, 4], log), sums);
  }
});

test("씨앗이 다르면 걸음마다 합이 다르다", () => {
  const { log, sums } = play(1, [0, 4]);
  replay(2, [0, 4], log).forEach((sum, k) => assert.notEqual(sum, sums[k]));
});

test("판정에 걸리는 것이 하나라도 다르면 합이 다르다", () => {
  const round = new Round(1, [0, 4]);
  const changes: Record<string, (r: Round) => void> = {
    난수: (r) => r["rng"]++,
    "칸의 상태": (r) => r["cells"][at(0, 0)]!++,
    x: (r) => r.runners[3]!.x++,
    y: (r) => r.runners[3]!.y++,
    방향: (r) => (r.runners[3]!.dir = ((r.runners[3]!.dir + 1) % 4) as Dir),
    "남은 쿨타임": (r) => r.runners[3]!.cooldown++,
    "떠 있는 칸": (r) => r.runners[3]!.airLeft++,
    "버틴 걸음": (r) => r.runners[3]!.steps++,
    "부딪힌 상대": (r) => r.runners[3]!.crashes++,
    "살아 있음": (r) => (r.runners[3]!.rank = 10),
    "안고 온 점수": (r) => (r.runners[3]!.carried = 10),
    "안고 온 연승": (r) => (r.runners[3]!.streak = 10),
  };
  const sums = Object.values(changes).map((change) => {
    const changed = round.copy();
    change(changed);
    return changed.checksum();
  });
  assert.equal(new Set([round.checksum(), ...sums]).size, sums.length + 1);
  assert.notEqual(new Round(1, [0, 5]).checksum(), round.checksum());
});

test("둘이 같은 걸음에 같은 빈칸에 들어서면 함께 탈락하고 그 칸은 빈칸으로 남는다", () => {
  const round = arrange(EVERYONE, [[10, 10, RIGHT], [12, 10, LEFT], [30, 30, UP], [40, 40, UP]]);
  round.step([], []);
  assert.deepEqual(round.runners.slice(0, 4).map((r) => r.rank), [4, 4, null, null]);
  assert.deepEqual(round.runners.slice(0, 2).map((r) => [r.x, r.score]), [[10, 0], [12, 0]]);
  assert.equal(cell(round, 11, 10), 0);
});

test("셋이 같은 걸음에 같은 빈칸에 들어서면 셋 다 탈락한다", () => {
  const round = arrange(EVERYONE, [[10, 10, RIGHT], [12, 10, LEFT], [11, 11, UP], [30, 30, UP], [40, 40, UP]]);
  round.step([], []);
  assert.deepEqual(round.runners.slice(0, 5).map((r) => r.rank), [5, 5, 5, null, null]);
  assert.deepEqual(round.runners.slice(0, 3).map((r) => r.score), [0, 0, 0]);
  assert.equal(cell(round, 11, 10), 0);
});

test("마주 달려 서로의 칸에 들어서면 둘 다 탈락하고 점수를 받지 않는다", () => {
  const round = arrange(EVERYONE, [[10, 10, RIGHT], [11, 10, LEFT], [30, 30, UP], [40, 40, UP]]);
  round.step([], []);
  assert.deepEqual(round.runners.slice(0, 4).map((r) => r.rank), [4, 4, null, null]);
  assert.deepEqual(round.runners.slice(0, 2).map((r) => r.score), [0, 0]);
});

test("부딪힌 담의 임자는 그 걸음이 끝난 뒤에도 살아 있을 때만 점수를 받는다", () => {
  for (const [crasher, owner] of [[0, 1], [1, 0]] as const) {
    for (const ownerCrashes of [false, true]) {
      const places: [number, number, Dir][] = [[30, 30, UP], [30, 30, UP], [50, 30, UP], [60, 30, UP]];
      places[crasher] = [10, 10, RIGHT];
      places[owner] = [11, 10, UP];
      const round = arrange(EVERYONE, places, ownerCrashes ? [[11, 9]] : []);
      round.step([], []);
      assert.equal(round.runners[crasher]!.rank, 4);
      assert.equal(round.runners[owner]!.rank, ownerCrashes ? 4 : null);
      assert.equal(round.runners[owner]!.score, ownerCrashes ? 0 : POINTS_PER_CRASH);
    }
  }
});

test("같은 걸음에 탈락한 쪽의 등수는 그 걸음 직전에 살아 있던 수다", () => {
  const round = arrange(EVERYONE, [[0, 10, LEFT], [0, 20, LEFT], [2, 30, LEFT], [40, 40, UP]]);
  while (!round.ended) round.step([], []);
  assert.deepEqual(round.runners.slice(0, 4).map((r) => r.rank), [4, 4, 2, 1]);
});

test("탈락한 걸음은 버틴 걸음으로 세지 않는다", () => {
  const round = arrange(EVERYONE, [[5, 10, LEFT], [40, 40, UP], [50, 50, UP]]);
  for (let k = 0; k < 6; k++) round.step([], []);
  assert.deepEqual(round.runners.slice(0, 2).map((r) => [r.rank, r.score]), [[3, 0], [null, 1]]);
});

test("AI가 갈 곳이 남이 들어선 칸뿐이면 들어서고 함께 탈락한다", () => {
  // 사람이 (11, 10)에 들어선다. 위를 보는 AI에게는 거기가 오른쪽이고, 나머지 두 쪽은 담이다.
  const round = arrange([0], [[12, 10, LEFT], [10, 10, UP], [30, 30, UP], [50, 50, UP]], [[10, 9], [9, 10]]);
  round.step([], []);
  assert.deepEqual(round.runners.slice(0, 4).map((r) => r.rank), [4, 4, null, null]);
  assert.equal(round.runners[1]!.dir, RIGHT);
  assert.equal(cell(round, 11, 10), 0);
});

test("AI는 앞 차례가 이 걸음에 들어선 칸을 막힌 칸으로 본다", () => {
  const round = arrange([0], [[12, 10, LEFT], [10, 10, RIGHT], [30, 30, UP]]);
  round.step([], []);
  assert.deepEqual(round.runners.slice(0, 2).map((r) => r.rank), [null, null]);
  assert.notEqual(round.runners[1]!.dir, RIGHT);
});

test("막으러 가는 AI는 가장 가까운 살아 있는 상대를, 같으면 차례가 앞인 쪽을 노린다", () => {
  const round = arrange([0], [[10, 10, UP], [40, 40, UP], [40, 44, RIGHT], [44, 40, UP]]);
  const target = () => round["targetOf"](round.runners[1]!);
  assert.deepEqual(target(), { x: 45, y: 44 });
  round.runners[2]!.rank = 4;
  assert.deepEqual(target(), { x: 44, y: 35 });
});

test("AI는 빈칸을 셀 때 이 걸음에 이미 탈락한 쪽을 상대로 치지 않는다", () => {
  // 상 실력의 AI에게 왼쪽은 다섯 칸짜리 막다른 길이고, 오른쪽은 넓지만 어귀에 이 걸음에 탈락하는 사람이 있다.
  const deadEnd = [15, 16, 17, 18, 19].flatMap((x): [number, number][] => [[x, 19], [x, 21]]);
  const places: [number, number, Dir][] = [[22, 21, RIGHT], [20, 60, UP], [40, 60, UP], [60, 60, UP], [20, 20, UP]];
  const round = arrange([0], places, [...deadEnd, [14, 20], [20, 19], [21, 19], [23, 21]]);
  const ai = round.runners[4]!;
  ai.cooldown = 1;
  round.step([], []);
  assert.ok(ai.skill!.mindsRivals);
  assert.deepEqual(round.runners.slice(0, 5).map((r) => r.rank), [5, null, null, null, null]);
  assert.equal(ai.dir, RIGHT);
});

test("상대를 헤아리는 AI만 상대가 먼저 닿을 칸을 빼고 센다", () => {
  // AI에게 왼쪽은 스무 칸짜리 막다른 길이고, 오른쪽은 두 칸 뒤가 넓지만 그 어귀에 사람이 먼저 닿는다.
  const passage = Array.from({ length: 23 }, (_, x) => x).filter((x) => x !== 20);
  const walls: [number, number][] = [...passage.flatMap((x): [number, number][] => [[x, 19], [x, 21]]), [20, 19]];
  for (const [chooser, dir] of [[4, LEFT], [2, RIGHT]] as const) {
    const places: [number, number, Dir][] = [[24, 21, UP], [10, 60, UP], [20, 60, UP], [30, 60, UP], [40, 60, UP]];
    places[chooser] = [20, 20, UP];
    const round = arrange([0], places, walls);
    const ai = round.runners[chooser]!;
    ai.cooldown = 1;
    round.step([], []);
    assert.equal(ai.skill!.mindsRivals, chooser === 4);
    assert.ok(round.runners.slice(0, 5).every((r) => r.rank === null));
    assert.equal(ai.dir, dir);
  }
});

test("사람이 모두 탈락해도 이어지고, 하나 남은 걸음에 AI가 1등으로 끝난다", () => {
  const round = new Round(5, [0]);
  let stepsWithoutPeople = 0;
  while (!round.ended) {
    assert.ok(alive(round).length >= 2);
    if (round.runners[0]!.rank !== null) stepsWithoutPeople++;
    round.step([], []);
  }
  assert.ok(stepsWithoutPeople > 1);
  const winners = round.runners.filter((r) => r.rank === 1);
  assert.equal(winners.length, 1);
  const winner = winners[0]!;
  assert.ok(winner.skill);
  assert.equal(winner.score, Math.floor(winner.steps / 6) + winner.crashes * POINTS_PER_CRASH + POINTS_FOR_FIRST);
});

test("마지막 셋이 같은 걸음에 탈락하면 1등이 없고 셋 다 3등이다", () => {
  const round = arrange(EVERYONE, [[0, 10, LEFT], [0, 20, LEFT], [0, 30, LEFT]]);
  round.step([], []);
  assert.ok(round.ended);
  assert.deepEqual(round.runners.slice(0, 3).map((r) => [r.rank, r.score]), [[3, 0], [3, 0], [3, 0]]);
});

test("나간 사람은 그 걸음에 탈락하고 담은 주인 없이 남는다", () => {
  const round = arrange([2, 5, 7, 8], [[10, 10, UP], [30, 30, UP], [11, 10, UP], [9, 10, RIGHT]]);
  round.step([], [2, 4]);
  // 자리 2가 나갔고, 자리 8이 그 걸음에 그의 담에 부딪혔다. 자리 4는 이 판에 없다.
  assert.deepEqual(round.runners.slice(0, 4).map((r) => r.rank), [4, null, null, 4]);
  assert.deepEqual([round.runners[0]!.y, round.runners[0]!.score, cell(round, 10, 10)], [10, 0, 1]);
});

test("움직임은 자리 번호로 찾고, 자리 번호가 작은 사람이 앞 차례다", () => {
  const round = arrange([7, 2], [[10, 10, UP], [30, 30, UP], [50, 50, UP]]);
  const moves: Moves = [];
  moves[2] = LEFT;
  moves[7] = RIGHT;
  round.step(moves, []);
  assert.deepEqual(round.runners.slice(0, 2).map((r) => [r.seat, r.x, r.y]), [[2, 9, 10], [7, 31, 30]]);
});

test("담을 넘으면 세 칸을 떠서 담이 서지 않고, 떠 있는 동안 다시 넘지 못해 넷째 칸에 내려앉는다", () => {
  const round = arrange([0, 1], [[10, 10, RIGHT], [60, 60, UP]], [[11, 10], [13, 10]]);
  const runner = round.runners[0]!;
  for (const move of ["jump", UP, "jump", UP] as Move[]) round.step([move], []);
  assert.deepEqual([runner.x, runner.y, runner.rank], [13, 9, null]);
  assert.equal(cell(round, 12, 10), 0);
  assert.equal(cell(round, 13, 9), 1);
});

test("시작하자마자 넘을 수 있고, 넘은 걸음부터 쿨타임이 지난 걸음에야 다시 넘는다", () => {
  assert.equal(JUMP_COOLDOWN_STEPS, Math.round(JUMP_COOLDOWN_SECONDS * 6));
  const round = arrange([0, 1], [[36, 71, UP], [60, 71, UP]]);
  const runner = round.runners[0]!;
  const jumped: number[] = [];
  // 걸음마다 넘으려 한다.
  for (let step = 1; step <= 1 + JUMP_COOLDOWN_STEPS; step++) {
    const { airLeft } = runner;
    round.step(["jump"], []);
    if (runner.airLeft > airLeft) jumped.push(step);
  }
  assert.deepEqual([jumped, runner.rank], [[1, 1 + JUMP_COOLDOWN_STEPS], null]);
});

test("쿨타임이 도는 동안에는 넘지 못하고, 떠 있어도 맵의 벽은 넘지 못한다", () => {
  const round = arrange(EVERYONE, [[10, 10, RIGHT], [1, 20, LEFT], [40, 40, UP], [50, 50, UP]], [[11, 10]]);
  round.runners[0]!.cooldown = 1;
  round.step(["jump", "jump"], []);
  assert.deepEqual(round.runners.slice(0, 2).map((r) => [r.rank, r.inAir]), [[4, false], [null, true]]);
  round.step([], []);
  assert.deepEqual([round.runners[1]!.rank, round.runners[1]!.x], [3, 0]);
});

test("갇힌 AI는 쿨타임이 끝난 걸음에 담을 넘는다", () => {
  // 중 실력의 AI가 벽 옆의 한 칸 폭 길에 갇혀 있고, 넘으면 넓다.
  const passage = [...Array(10).keys()].map((x): [number, number] => [x, 19]);
  for (const [cooldown, jumps] of [[0, true], [1, false]] as const) {
    const round = arrange([0], [[60, 60, UP], [50, 60, UP], [5, 20, RIGHT]], [...passage, ...passage.map(([x]): [number, number] => [x, 21]), [7, 20]]);
    const ai = round.runners[2]!;
    ai.cooldown = cooldown;
    round.step([], []);
    assert.deepEqual([ai.rank, ai.inAir, ai.cooldown], [null, jumps, jumps ? JUMP_COOLDOWN_STEPS - 1 : 0]);
  }
});

test("사람이 하나에서 열까지 상 실력의 AI는 많아야 하나이고, 상, 중, 하의 수가 기획서의 표와 같다", () => {
  const [strong, middle, weak] = [6400, 200, 40].map((sightCells) =>
    EVERYONE.map((_, i) => new Round(1, EVERYONE.slice(0, i + 1)).runners.filter((r) => r.skill?.sightCells === sightCells).length));
  assert.deepEqual(strong, [1, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(middle, [3, 3, 2, 2, 1, 1, 1, 1, 0, 0]);
  assert.deepEqual(weak, [5, 4, 4, 3, 3, 2, 2, 1, 1, 0]);
});

test("사본을 밀어도 원본은 그대로이고, 같은 입력으로 밀면 끝까지 같다", () => {
  const { log } = play(3, [0, 4]);
  const half = log.length >> 1;
  const round = new Round(3, [0, 4]);
  for (const moves of log.slice(0, half)) round.step(moves, []);
  const before = round.checksum();
  const copy = round.copy();
  assert.equal(copy.checksum(), before);
  const places = (r: Round) => JSON.stringify(r.runners);
  const ofCopy = log.slice(half).map((moves) => (copy.step(moves, []), [copy.checksum(), places(copy)]));
  assert.equal(round.checksum(), before);
  const ofRound = log.slice(half).map((moves) => (round.step(moves, []), [round.checksum(), places(round)]));
  assert.ok(round.ended);
  assert.deepEqual(ofRound, ofCopy);
});

test("사람이 하나, 넷, 열이어도 끝까지 돈다", () => {
  for (const seats of [[6], [1, 3, 5, 9], EVERYONE]) {
    const { round } = play(7, seats);
    assert.deepEqual(round.runners.map((r) => r.seat), EVERYONE.map((id) => seats[id] ?? null));
    assert.equal(round.runners.filter((r) => r.skill).length, RUNNERS - seats.length);
    assert.ok(round.runners.every((r) => r.rank !== null));
  }
});
