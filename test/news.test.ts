import assert from "node:assert/strict";
import test from "node:test";
import { News, type Cause } from "../src/news.ts";
import { RoundPath, type Play } from "../src/path.ts";
import { Round, type Dir } from "../src/round.ts";
import { GRID_CELLS, NOTICE_SECONDS, POINTS_FOR_FIRST, POINTS_PER_CRASH, RUNNERS, SPECTATE_AFTER_SECONDS, SPECTATE_REASON_SECONDS } from "../src/tuning.ts";
import { FakeRoom } from "./fake-room.ts";

console.log = () => {};

const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
const EVERYONE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ME = 2;
const TREE = RUNNERS + 2, ROCK = RUNNERS + 3, VILLAGE_THING = RUNNERS + 4;
const at = (x: number, y: number) => (y + 1) * (GRID_CELLS + 2) + x + 1;

// 지형지물이 없는 골목에 사람 열을 멀리 떼어 세우고, 적은 쪽만 자리를 옮긴다. 생김새는 차례와 다르게 둔다.
function arrange(places: Record<number, [x: number, y: number, dir: Dir]>, things: [x: number, y: number, thing: number][] = []) {
  const round = new Round(1, EVERYONE);
  for (let y = 0; y < GRID_CELLS; y++) for (let x = 0; x < GRID_CELLS; x++) round["cells"][at(x, y)] = 0;
  for (const r of round.runners) {
    [r.x, r.y, r.dir] = places[r.id] ?? [20 + r.id * 4, 60, UP];
    r.look = 9 - r.id;
    round["cells"][at(r.x, r.y)] = r.id + 1;
  }
  for (const [x, y, thing] of things) round["cells"][at(x, y)] = thing;
  return newsOf(round);
}
function newsOf(round: Round) {
  const play = { firm: { round }, gone: [] as number[], me: round.runners[ME]! };
  return { round, play, news: new News(play as unknown as Play) };
}
const wallOf = (id: number): Cause => ({ look: 9 - id });
const told = (news: News) => news.notices.map(({ look, cause }) => [9 - look, cause]);

const CRASHES: [name: string, dir: Dir, place: [x: number, y: number], thing: number | null, cause: Cause][] = [
  ["나무", RIGHT, [10, 10], TREE, "tree"],
  ["바위", DOWN, [10, 10], ROCK, "rock"],
  ["마을 물건", LEFT, [10, 10], VILLAGE_THING, "thing"],
  ["맵의 벽", UP, [10, 0], null, "edge"],
];
for (const [name, dir, [x, y], thing, cause] of CRASHES) {
  test(`알림의 까닭: ${name}`, () => {
    const ahead = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]][dir]!;
    const { round, news } = arrange({ 5: [x, y, dir] }, thing === null ? [] : [[ahead[0]!, ahead[1]!, thing]]);
    round.step([], []);
    news.settle(0);
    assert.deepEqual(told(news), [[5, cause]]);
  });
}

test("내가 탈락한 뒤 SPECTATE_AFTER_SECONDS 동안만 방금 탈락한 것이다", () => {
  const { round, news } = arrange({ [ME]: [10, 10, RIGHT], 5: [40, 40, RIGHT] }, [[11, 10, TREE], [42, 40, TREE]]);
  assert.equal(news.fresh, false);
  round.step([], []);
  news.settle(10);
  news.expire(10 + SPECTATE_AFTER_SECONDS - 0.01);
  assert.equal(news.fresh, true);
  // 남이 탈락해도 늘지 않는다.
  round.step([], []);
  news.settle(11);
  news.expire(10 + SPECTATE_AFTER_SECONDS);
  assert.equal(news.fresh, false);
});

test("알림의 까닭: 남의 담, 제 담, 시든 담", () => {
  const { round, news } = arrange({ 5: [10, 10, RIGHT], 7: [11, 10, UP], 4: [30, 30, UP], 8: [12, 10, LEFT] });
  round.step([], []);
  news.settle(0);
  assert.deepEqual(told(news), [[5, wallOf(7)], [8, wallOf(7)]]);
  // 4가 한 바퀴 돌아 제 담에 부딪힌다.
  for (const dir of [RIGHT, DOWN, LEFT] as const) round.step(EVERYONE.map((id) => (id === 4 ? dir : undefined)), []);
  news.settle(0);
  assert.deepEqual(told(news)[2], [4, wallOf(4)]);
  // 9가 먼저 탈락한 5의 담에 부딪힌다.
  Object.assign(round.runners[9]!, { x: 10, y: 11, dir: UP });
  round.step([], []);
  news.settle(0);
  assert.deepEqual(told(news)[3], [9, "faded"]);
});

test("담의 주인이 나중에 탈락해도 까닭은 그의 담이다", () => {
  const { round, news } = arrange({ 5: [10, 10, RIGHT], 7: [11, 10, UP] }, [[11, 8, TREE]]);
  round.step([], []);
  round.step([], []);
  // 두 걸음이 한꺼번에 굳은 뒤에 읽는다.
  news.settle(0);
  assert.deepEqual(told(news), [[5, wallOf(7)], [7, "tree"]]);
});

test("한 칸에 함께 들어서면 서로의 담이고, 같은 걸음에 같은 나무면 나무다", () => {
  const met = arrange({ 5: [10, 10, RIGHT], 7: [12, 10, LEFT] });
  met.round.step([], []);
  met.news.settle(0);
  assert.deepEqual(told(met.news), [[5, wallOf(7)], [7, wallOf(5)]]);
  const tree = arrange({ 5: [10, 10, RIGHT], 7: [12, 10, LEFT] }, [[11, 10, TREE]]);
  tree.round.step([], []);
  tree.news.settle(0);
  assert.deepEqual(told(tree.news), [[5, "tree"], [7, "tree"]]);
});

test("알림의 까닭: 나감", () => {
  const { round, play, news } = arrange({ 5: [10, 10, RIGHT] }, [[11, 10, TREE]]);
  play.gone.push(5);
  round.step([], play.gone);
  news.settle(0);
  assert.deepEqual(told(news), [[5, "exit"]]);
  // 탈락한 뒤에 나간 것은 다시 알리지 않는다.
  round.step([], play.gone);
  news.settle(1);
  assert.equal(news.notices.length, 1);
});

test("알림과 오른 점수는 NOTICE_SECONDS 뒤에 사라지고, 이어 얻은 점수는 더해진다", () => {
  const { round, news } = arrange({ [ME]: [11, 10, UP], 5: [10, 10, RIGHT], 7: [12, 10, LEFT], 8: [9, 9, RIGHT] });
  round.step([], []);
  news.settle(10);
  assert.deepEqual([news.notices.length, news.gain, news.score], [2, 20, 20]);
  round.step([], []);
  news.settle(11);
  assert.deepEqual([news.notices.length, news.gain, news.alive], [3, 30, 7]);
  news.expire(10 + NOTICE_SECONDS);
  assert.deepEqual([told(news), news.gain], [[[8, wallOf(ME)]], 30]);
  news.expire(11 + NOTICE_SECONDS);
  assert.deepEqual([news.notices, news.gain, news.score], [[], 0, 30]);
});

test("내가 1등이면 1등 점수를 뺀 내 점수를 알린다", () => {
  const { round, play, news } = arrange({ [ME]: [11, 10, UP], 5: [10, 10, RIGHT] });
  round.step([], EVERYONE.filter((id) => id !== ME && id !== 5));
  news.settle(0);
  assert.deepEqual([play.me.rank, play.me.score, news.score, news.gain], [1, POINTS_PER_CRASH + POINTS_FOR_FIRST, POINTS_PER_CRASH, POINTS_PER_CRASH]);
});

test("소리: 내 탈락, 내 담에 부딪힌 상대, 그 밖의 탈락, 나감", () => {
  const heard = (news: News) => {
    const sounds = [...news.sounds.keys()];
    news.sounds.clear();
    return sounds;
  };
  const { round, play, news } = arrange({ [ME]: [11, 10, UP], 5: [10, 10, RIGHT], 7: [12, 10, LEFT], 8: [40, 40, RIGHT], 4: [9, 9, RIGHT] }, [[41, 40, TREE], [11, 7, TREE]]);
  round.step([], []);
  news.settle(0);
  // 내 담에 둘이 부딪혀도 하나다.
  assert.deepEqual(heard(news), ["hit", "fall"]);
  play.gone.push(9);
  round.step([], play.gone);
  news.settle(0);
  assert.deepEqual(heard(news).sort(), ["fall", "hit"]);
  round.step([], []);
  news.settle(0);
  assert.deepEqual(heard(news), ["out"]);
  // 내가 탈락한 뒤에는 내 담도 시든 담이다.
  Object.assign(round.runners[3]!, { x: 10, y: 9, dir: RIGHT });
  round.step([], []);
  news.settle(0);
  assert.deepEqual(heard(news), ["fall"]);
});

test("소리: 함께 탈락하면 내 탈락이고, 1등은 1등이 있을 때만 난다", () => {
  const met = arrange({ [ME]: [10, 10, RIGHT], 7: [12, 10, LEFT] });
  met.round.step([], []);
  met.news.settle(0);
  assert.deepEqual([...met.news.sounds.keys()], ["out", "fall"]);
  const won = arrange({});
  won.round.step([], EVERYONE.filter((id) => id !== 5));
  won.news.settle(0);
  assert.deepEqual([...won.news.sounds.keys()], ["fall", "out", "win"]);
  const none = arrange({});
  none.round.step([], EVERYONE);
  none.news.settle(0);
  assert.deepEqual([...none.news.sounds.keys()], ["fall", "out"]);
});

// 지켜보는 판에는 내 캐릭터가 없다.
const watched = (round: Round, gone: number[] = []) => new News({ firm: { round }, gone, me: null } as unknown as Play);

test("받은 판에서 이미 탈락해 있던 쪽은 알리지 않고, 그 뒤의 탈락만 알린다", () => {
  const { round } = arrange({ 5: [10, 10, RIGHT], 7: [40, 40, RIGHT], 8: [50, 10, RIGHT] }, [[11, 10, TREE], [42, 40, ROCK]]);
  // 8은 나갔다.
  round.step([], [8]);
  const news = watched(round, [8]);
  assert.deepEqual([news.notices, [...news.sounds], news.alive], [[], [], 8]);
  round.step([], [8]);
  news.settle(0);
  assert.deepEqual([told(news), [...news.sounds]], [[[7, "rock"]], ["fall"]]);
});

test("지켜보는 판에는 내 점수, 내 탈락, 내 담에 부딪힌 소리, 오른 점수가 없다", () => {
  const { round } = arrange({ [ME]: [11, 10, UP], 5: [10, 10, RIGHT] }, [[11, 8, TREE]]);
  const news = watched(round);
  round.step([], []);
  news.settle(0);
  assert.deepEqual([news.score, news.gain, told(news), [...news.sounds]], [null, 0, [[5, wallOf(ME)]], ["fall"]]);
  news.sounds.clear();
  round.step([], []);
  news.settle(0);
  assert.notEqual(round.runners[ME]!.rank, null);
  assert.deepEqual([news.fresh, [...news.sounds]], [false, ["fall"]]);
  // 1등 소리는 난다.
  round.step([], EVERYONE.filter((id) => id !== 6));
  news.settle(0);
  assert.ok(news.sounds.has("win"));
});

test("구경하는 까닭은 판이 처음 보인 때부터 SPECTATE_REASON_SECONDS 동안만 보이고, 판에 선 사람에게는 없다", () => {
  const { round, news } = arrange({});
  assert.equal(news.explains(10), false);
  const guest = watched(round);
  assert.equal(SPECTATE_REASON_SECONDS, 5);
  assert.deepEqual([10, 12, 14.99, 15, 100].map((now) => guest.explains(now)), [true, true, true, false, false]);
});

test("앞선 판에서만 탈락했다 고쳐지는 것은 알리지 않는다", () => {
  const room = new FakeRoom(2);
  const [mine, other] = room.windows.map((window) => new RoundPath(window));
  const open = (round: Round, x: number, y: number) => round["cells"][at(x, y)] === 0;
  let news: News | null = null;
  // 앞선 판에서 탈락했던 상대가 되살아난 수
  let mended = 0;
  let doomed = false;
  while (!mine!.play?.next) {
    const bundle = room.close();
    for (const window of room.windows) window.receive(bundle);
    if (!mine!.play) continue;
    news ??= new News(mine!.play);
    news.settle(0);
    // 상대는 벽 앞에서 꺾고, 그 꺾기는 늦게 닿는다. 그동안 내 앞선 판에서는 상대가 곧게 가 부딪힌다.
    const { me, firm } = other!.play!;
    other!.foresee(firm.steps, () => {});
    const near = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([x, y]) => [1, 2, 3].every((n) => open(firm.round, me.x + x * n, me.y + y * n)));
    const side = [1, 3].map((turn) => ((me.dir + turn) % 4) as Dir).find((dir) => near[dir]);
    if (!near[me.dir] && side !== undefined) other!.ask(side);
    const { round } = mine!.play.firm;
    mine!.foresee(mine!.play.firm.steps + 5, () => {});
    const wasDoomed = doomed;
    doomed = mine!.play.ahead.runners[me.id]!.rank !== null;
    if (wasDoomed && !doomed) mended++;
    const out = round.runners.filter((r) => r.rank !== null && r.rank > 1);
    assert.deepEqual(news.notices.map(({ look }) => look).sort(), out.map((r) => r.look).sort());
    assert.deepEqual([news.score, news.alive], [round.runners.find((r) => r.seat === 0)!.score, RUNNERS - out.length]);
  }
  assert.ok(mended > 0);
});
