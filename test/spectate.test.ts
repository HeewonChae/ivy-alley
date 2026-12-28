import assert from "node:assert/strict";
import test from "node:test";
import { Round, type Dir } from "../src/round.ts";
import { firstOf, Spectator } from "../src/spectate.ts";
import { GRID_CELLS, RUNNERS, SPECTATE_AFTER_SECONDS } from "../src/tuning.ts";

const UP = 0, RIGHT = 1, LEFT = 3;
const EVERYONE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ME = 2;
const TREE = RUNNERS + 2, ROCK = RUNNERS + 3;
const at = (x: number, y: number) => (y + 1) * (GRID_CELLS + 2) + x + 1;

// 지형지물이 없는 골목에 열을 멀리 떼어 세우고, 적은 쪽만 자리를 옮긴다. 내가 부딪힐 것은 (11, 10)에 둔다.
function arrange(places: Record<number, [x: number, y: number, dir: Dir]>) {
  const round = new Round(1, EVERYONE);
  round["cells"].forEach((_, i) => (round["cells"][i] = i % (GRID_CELLS + 2) % (GRID_CELLS + 1) === 0 ? RUNNERS + 1 : 0));
  for (const r of round.runners) {
    [r.x, r.y, r.dir] = places[r.id] ?? [20 + r.id * 4, 60, UP];
    round["cells"][at(r.x, r.y)] = r.id + 1;
  }
  return round;
}
// 점수는 버틴 걸음으로 준다.
const score = (round: Round, points: Record<number, number>) => {
  for (const [id, seconds] of Object.entries(points)) round.runners[Number(id)]!.steps = seconds * 6;
};
const out = (round: Round, ...ids: number[]) => ids.forEach((id) => (round.runners[id]!.rank = 9));
const after = (spectator: Spectator, round: Round, seconds: number) => (spectator.look(round, seconds), spectator.target);

// 내가 7의 담에 부딪혔다. 점수는 5가 가장 높다.
function crashed() {
  const round = arrange({ [ME]: [10, 10, RIGHT], 7: [11, 10, UP] });
  score(round, { 5: 50 });
  round.step([], []);
  assert.deepEqual([round.runners[ME]!.rank, round.runners[7]!.rank], [10, null]);
  return { round, spectator: new Spectator(ME) };
}

test("탈락하기 전에는 나를 따라간다", () => {
  const round = arrange({});
  assert.equal(after(new Spectator(ME), round, 100), ME);
});

test("탈락한 자리에 2초 멈췄다가 부딪힌 담의 주인을 따라간다", () => {
  const { round, spectator } = crashed();
  assert.equal(SPECTATE_AFTER_SECONDS, 2);
  assert.equal(after(spectator, round, 1.9), ME);
  assert.equal(after(spectator, round, 0.1), 7);
  assert.equal(after(spectator, round, 100), 7);
});

test("담의 주인이 2초 안에 탈락하면 점수가 가장 높은 쪽을 따라간다", () => {
  const { round, spectator } = crashed();
  assert.equal(after(spectator, round, 1.9), ME);
  out(round, 7);
  assert.equal(after(spectator, round, 0.1), 5);
});

test("담의 주인이 같은 걸음에 탈락하면 점수가 가장 높은 쪽을 따라간다", () => {
  const round = arrange({ [ME]: [10, 10, RIGHT], 7: [11, 10, LEFT] });
  score(round, { 5: 50 });
  round.step([], []);
  assert.deepEqual([round.runners[ME]!.rank, round.runners[7]!.rank], [10, 10]);
  assert.equal(after(new Spectator(ME), round, 2), 5);
});

test("나무, 바위, 벽, 시든 담, 내 담에 부딪히면 점수가 가장 높은 쪽을 따라간다", () => {
  const hits: Record<string, (round: Round) => void> = {
    나무: (round) => (round["cells"][at(11, 10)] = TREE),
    바위: (round) => (round["cells"][at(11, 10)] = ROCK),
    벽: (round) => Object.assign(round.runners[ME]!, { x: GRID_CELLS - 1 }),
    "시든 담": (round) => {
      round["cells"][at(11, 10)] = 7 + 1;
      out(round, 7);
    },
    "내 담": (round) => (round["cells"][at(11, 10)] = ME + 1),
  };
  for (const [name, put] of Object.entries(hits)) {
    const round = arrange({ [ME]: [10, 10, RIGHT] });
    score(round, { 5: 50 });
    put(round);
    round.step([], []);
    assert.notEqual(round.runners[ME]!.rank, null, name);
    assert.equal(after(new Spectator(ME), round, 2), 5, name);
  }
});

test("둘이 같은 빈칸에 들어서 함께 탈락하면 어느 쪽이 나여도 점수가 가장 높은 쪽을 따라간다", () => {
  const round = arrange({ [ME]: [10, 10, RIGHT], 7: [12, 10, LEFT] });
  score(round, { 5: 50 });
  round.step([], []);
  for (const me of [ME, 7]) {
    assert.equal(round.runners[me]!.rank, 10);
    assert.equal(after(new Spectator(me), round, 2), 5);
  }
});

test("방을 나가 탈락한 쪽을 따라가고 있었으면 점수가 가장 높은 쪽으로 옮긴다", () => {
  const { round, spectator } = crashed();
  after(spectator, round, 2);
  round.step([], [7]);
  assert.equal(after(spectator, round, 1.9), 7);
  assert.equal(after(spectator, round, 0.1), 5);
});

test("점수가 같으면 차례가 앞인 쪽이고, 탈락한 쪽의 점수는 치지 않는다", () => {
  const round = arrange({ [ME]: [0, 10, LEFT] });
  score(round, { 1: 90, 4: 50, 8: 50 });
  out(round, 1);
  round.step([], []);
  assert.equal(after(new Spectator(ME), round, 2), 4);
});

test("따라가던 쪽이 탈락하면 그 자리에 2초 멈췄다가 그가 부딪힌 담의 주인을 따라간다", () => {
  const { round, spectator } = crashed();
  after(spectator, round, 2);
  const [followed, killer] = [round.runners[7]!, round.runners[3]!];
  round["cells"][at(followed.x, followed.y - 1)] = killer.id + 1;
  round.step([], []);
  assert.notEqual(followed.rank, null);
  assert.equal(after(spectator, round, 1.9), 7);
  assert.equal(after(spectator, round, 0.1), 3);
});

test("좌우로 바꾸면 판의 차례에서 살아 있는 쪽만 돌고 끝에서 처음으로 이어진다", () => {
  const { round, spectator } = crashed();
  out(round, 0, 4, 8);
  after(spectator, round, 2);
  const turn = (by: 1 | -1) => (spectator.turn(round, by), spectator.target);
  assert.deepEqual([1, 1, 1, 1, 1, 1].map(() => turn(1)), [9, 1, 3, 5, 6, 7]);
  assert.deepEqual([1, 1, 1, 1, 1, 1].map(() => turn(-1)), [6, 5, 3, 1, 9, 7]);
});

test("멈춰 있는 동안 바꾸면 곧바로 옮기고, 새 상대가 탈락하면 다시 2초를 센다", () => {
  const { round, spectator } = crashed();
  after(spectator, round, 1.5);
  spectator.turn(round, 1);
  assert.equal(spectator.target, 3);
  assert.equal(after(spectator, round, 100), 3);
  out(round, 3);
  assert.equal(after(spectator, round, 1.9), 3);
  assert.equal(after(spectator, round, 0.1), 5);
});

test("받은 판에서는 점수가 가장 높은 쪽부터, 끊겼다 돌아온 사람은 달리고 있는 제 캐릭터부터 따라간다", () => {
  const round = new Round(1, [1, 4]);
  // 자리 4의 차례는 1이고, 2부터는 자리 번호가 없는 AI다. 탈락한 쪽의 점수는 치지 않는다.
  score(round, { 3: 90, 5: 50, 7: 50 });
  out(round, 3);
  assert.equal(firstOf(round, null), 5);
  assert.equal(firstOf(round, 4), 1);
  // 그 판의 열에 없거나 이미 탈락했다.
  assert.equal(firstOf(round, 0), 5);
  out(round, 1);
  assert.equal(firstOf(round, 4), 5);
});

test("이미 끝난 판을 받으면 결과의 맨 위에 놓이는 쪽을 비춘다", () => {
  const won = arrange({});
  won.step([], EVERYONE.filter((id) => id !== 6));
  assert.equal(firstOf(won, ME), 6);
  const none = arrange({});
  score(none, { 5: 50 });
  none.step([], EVERYONE);
  assert.equal(firstOf(none, ME), 5);
});

test("끝난 판에서는 좌우로 바꿔도 결과가 뜰 때까지 보던 자리에 머문다", () => {
  const round = arrange({});
  const spectator = new Spectator(ME);
  round.step([], EVERYONE.filter((id) => id !== 6));
  spectator.turn(round, 1);
  assert.equal(spectator.target, ME);
  assert.equal(after(spectator, round, 0), 6);
});

test("판이 끝나면 멈춰 있던 동안에도 곧바로 1등을 따라가 머물고, 바꿔도 그대로다", () => {
  const round = arrange({ [ME]: [0, 10, LEFT] });
  out(round, ...EVERYONE.filter((id) => id !== ME && id !== 6));
  round.step([], []);
  assert.deepEqual([round.ended, round.runners[6]!.rank], [true, 1]);
  const spectator = new Spectator(ME);
  assert.equal(after(spectator, round, 0), 6);
  spectator.turn(round, 1);
  assert.equal(after(spectator, round, 100), 6);
  assert.equal(after(new Spectator(6), round, 100), 6);
});

test("마지막까지 남은 쪽이 함께 탈락하면 그 가운데 점수가 높은 쪽이고, 같으면 차례가 앞인 쪽이다", () => {
  const ending = () => {
    const round = arrange({ [ME]: [0, 10, LEFT], 6: [0, 20, LEFT] });
    out(round, ...EVERYONE.filter((id) => id !== ME && id !== 6));
    score(round, { 1: 90 });
    round.step([], []);
    return round;
  };
  const round = ending();
  score(round, { 6: 50 });
  const spectator = new Spectator(ME);
  assert.equal(after(spectator, round, 0), 6);
  spectator.turn(round, 1);
  assert.equal(spectator.target, 6);
  assert.equal(after(new Spectator(6), ending(), 0), ME);
});
