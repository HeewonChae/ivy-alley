import assert from "node:assert/strict";
import test from "node:test";
import { bestWith } from "../src/news.ts";
import { RoundPath, type Play, type Player, type Result } from "../src/path.ts";
import { randomFrom, type Dir } from "../src/round.ts";
import { AI_NAMES, RUNNERS } from "../src/tuning.ts";
import { HEADER_KEY, readRoom, readState, ROOM_KEY, roundByteOf, writeHeader, writeRoom, writeState, type RoundHeader } from "../src/values.ts";
import { FakeRoom, type Bundle, type Window } from "./fake-room.ts";

const SEED = 20261227;
const RESULT_TICKS = 50;
const LONGEST_TICKS = 3000;
const FIRST: RoundHeader = { number: 1, opensAt: 0, streak: 0, winner: 0, lines: [] };

console.log = () => {};

// 창 하나. 판마다 걸음의 합과 열, 끝난 판 머리, 보인 결과를 적는다.
interface Screen {
  window: Window;
  path: RoundPath;
  // 판이 열린 박자(흉내 방이 센 것)
  opened: Record<number, number>;
  rows: Record<number, Player[]>;
  sums: Record<number, number[]>;
  ended: Record<number, string>;
  results: Record<number, Result>;
}

class Stage {
  readonly room: FakeRoom;
  screens: Screen[] = [];
  // 판이 열린 박자에 모든 창의 판에 똑같이 하는 일
  arrange: (play: Play) => void = () => {};
  // 박자가 밀린 창과 아직 받지 못한 묶음
  private readonly held = new Map<Screen, Bundle[]>();

  constructor(seats: number, options?: ConstructorParameters<typeof FakeRoom>[1]) {
    this.room = new FakeRoom(seats, options);
    this.screens = this.room.windows.map((window) => this.show(window));
  }

  enter(login: string) {
    const screen = this.show(this.room.enter(login));
    this.screens.push(screen);
    return screen;
  }

  leave(screen: Screen) {
    this.screens = this.screens.filter((each) => each !== screen);
    this.room.leave(screen.window.me);
  }

  // told가 거짓이면 방은 끊긴 것을 아직 모른다.
  drop(screen: Screen, told = true) {
    screen.window.drop();
    if (told) this.room.away(screen.window.me);
  }

  // 나감 없이 죽는다.
  die(screen: Screen, told: boolean) {
    this.screens = this.screens.filter((each) => each !== screen);
    if (told) this.room.away(screen.window.me);
  }

  revisit(seat: number) {
    const screen = this.show(this.room.revisit(seat));
    this.screens.push(screen);
    return screen;
  }

  // 이 창의 박자가 밀리기 시작한다.
  hold(screen: Screen) {
    this.held.set(screen, []);
  }

  // 밀린 박자가 한꺼번에 닿는다.
  wake(screen: Screen) {
    const bundles = this.held.get(screen)!;
    this.held.delete(screen);
    for (const bundle of bundles) this.receive(screen, bundle);
  }

  tick(count = 1) {
    for (let i = 0; i < count; i++) {
      const bundle = this.room.close();
      for (const screen of this.screens) {
        const waiting = this.held.get(screen);
        if (waiting) waiting.push(bundle);
        else this.receive(screen, bundle);
      }
    }
  }

  private receive({ window, path, opened, rows, sums, ended, results }: Screen, bundle: Bundle) {
    const before = path.play;
    const steps = before?.firm.steps;
    window.receive(bundle);
    const { play, result } = path;
    if (result) results[result.number] = result;
    if (!play) return;
    if (play !== before) {
      opened[play.number] = this.room.now;
      rows[play.number] = play.row;
      sums[play.number] = [];
      this.arrange(play);
    } else if (play.firm.steps !== steps) sums[play.number]!.push(play.firm.round.checksum());
    if (play.next) ended[play.number] = String(writeHeader(play.next));
  }

  until(done: () => boolean) {
    for (let n = 0; !done(); n++) {
      assert.ok(n < LONGEST_TICKS);
      this.tick();
    }
  }
  // 모든 창이 number판에 설 때까지
  toRound(number: number) {
    this.until(() => this.screens.every(({ path }) => path.play?.number === number));
  }
  toEnd() {
    this.until(() => this.screens.some(({ path }) => path.play?.next));
  }

  private show(window: Window): Screen {
    return { window, path: new RoundPath(window), opened: {}, rows: {}, sums: {}, ended: {}, results: {} };
  }
}
// 창마다 같은 것을 하나로 모은다.
function agreed<T>(values: T[]) {
  for (const value of values) assert.deepEqual(value, values[0]);
  return values[0]!;
}

// 첫 걸음에 판이 끝나고 wins가 참인 쪽이 1등이 되게 한다.
const crown = (wins: (r: Play["firm"]["round"]["runners"][number]) => boolean) => (play: Play) => {
  for (const r of play.firm.round.runners) if (!wins(r)) r.rank = RUNNERS;
};
const crownSeat = (seat: number) => crown((r) => r.seat === seat);
const crownAi = crown((r) => r.id === RUNNERS - 1);
// 끝의 둘이 갇혀 첫 걸음에 함께 탈락한다. 점수는 차례가 뒤인 쪽이 높다.
const crownNobody = (play: Play) => {
  crown((r) => r.id >= RUNNERS - 2)(play);
  play.firm.round["cells"].fill(RUNNERS + 3);
  for (const r of play.firm.round.runners) r.cooldown = 10;
  play.firm.round.runners[RUNNERS - 1]!.crashes = 1;
};
const carriedIn = (play: Play) => play.firm.round.runners.map(({ carried, streak }) => [carried, streak]);
const nobody = Array.from({ length: RUNNERS }, () => [0, 0]);

const seedsIn = (stage: Stage) => stage.room.log.flatMap(({ told }) => told.filter((each) => each.name === "shared" && each.key === ROOM_KEY));

test("빈 방에서는 방장이 씨앗을 한 번 쓰고, 첫 판이 들어온 지 네 박자 안에 열린다", () => {
  const stage = new Stage(3, { shared: {} });
  stage.toRound(1);
  assert.ok(stage.room.now <= 4);
  assert.equal(seedsIn(stage).length, 1);
  agreed(stage.screens.map(({ path }) => path.play!.firm.round.checksum()));
});

test("세 판을 내리 뛰어도 판마다 합과 판 머리와 결과가 창마다 같다", () => {
  const stage = new Stage(3);
  stage.until(() => {
    // 자리마다 다른 때에 꺾는다.
    for (const { path, window } of stage.screens) {
      if (!path.play || path.play.next) continue;
      path.foresee(path.play.firm.steps, () => {});
      if (path.play.firm.steps % (4 + window.me) === 0) path.ask(((path.play.me.dir + 1) % 4) as Dir);
    }
    return stage.screens.every(({ ended }) => ended[3]);
  });
  const { opened } = agreed(stage.screens.map(({ opened, rows, sums, ended }) => ({ opened, rows, sums, ended })));
  const results = agreed(stage.screens.map(({ results }) => Object.values(results).map(({ number, lines }) => ({ number, lines: lines.map(({ mine, ...line }) => line) }))));
  assert.deepEqual(results.map(({ number, lines }) => [number, lines.length]), [[1, 10], [2, 10], [3, 10]]);
  for (const number of [1, 2, 3]) {
    const { sums, results: mine } = stage.screens[1]!;
    assert.ok(sums[number]!.length > 50);
    assert.deepEqual(mine[number]!.lines.filter((line) => line.mine).map(({ name }) => name), ["player-1"]);
    if (number > 1) assert.equal(opened[number]! - opened[number - 1]!, 20 + Math.ceil((sums[number - 1]!.length * 10) / 6) + RESULT_TICKS);
  }
  // 등수가 같으면 점수가 높은 쪽이 위다.
  for (const { lines } of results) {
    for (let i = 1; i < lines.length; i++) {
      const [above, below] = [lines[i - 1]!, lines[i]!];
      assert.ok(above.rank < below.rank || (above.rank === below.rank && above.score >= below.score));
    }
  }
});

test("판의 것은 판마다 새로 시작한다", () => {
  const stage = new Stage(1);
  stage.toRound(1);
  const [{ path }] = stage.screens as [Screen];
  stage.tick(25);
  path.foresee(path.play!.firm.steps, () => {});
  path.ask(((path.play!.me.dir + 1) % 4) as Dir);
  stage.toRound(2);
  const play = path.play!;
  assert.equal(path.result, null);
  assert.deepEqual([play.aheadSteps, play.shown, play.stale, play.gone, play.inputs.first, play.inputs.kept, play.inputs.start, play.checked, play.checksum], [0, 0, true, [], 0, [], null, 0, 0]);
  assert.deepEqual(Object.values(play.tally).slice(0, 5), [0, 0, 0, 0, 0]);
  assert.ok(play.firm.round.runners.every((r) => r.cooldown === 0 && r.rank === null));
});

test("판이 도는 중에 온 창은 안내를 보다 결과를 보고 다음 판에 선다. 결과가 보이는 중에 온 창도 결과를 보고 선다", () => {
  const stage = new Stage(2);
  stage.toRound(1);
  stage.tick(30);
  const third = stage.enter("third");
  stage.tick(5);
  assert.deepEqual([third.path.play, third.path.result, third.path.secondsToOpen], [null, null, null]);
  stage.toEnd();
  stage.tick(2);
  const fourth = stage.enter("fourth");
  for (const { path } of [third, fourth]) {
    assert.deepEqual(path.result!.lines.map(({ mine, ...line }) => line), stage.screens[0]!.path.result!.lines.map(({ mine, ...line }) => line));
    assert.ok(path.result!.lines.every((line) => !line.mine));
    assert.equal(path.secondsToOpen, 5);
  }
  const left = stage.screens.map(({ path }) => path.ticksToOpen(0));
  stage.tick(20);
  assert.deepEqual(stage.screens.map(({ path }) => path.ticksToOpen(0)), left.map((ticks) => ticks - 20));
  // 박자가 늦으면 다음 박자의 몫까지만 준다.
  assert.deepEqual(stage.screens.map(({ path }) => path.ticksToOpen(Infinity)), left.map((ticks) => ticks - 21));
  stage.toRound(2);
  stage.until(() => stage.screens.every(({ ended }) => ended[2]));
  assert.deepEqual(agreed(stage.screens.map(({ rows }) => rows[2]!.map(({ login }) => login))), ["player-0", "player-1", "third", "fourth"]);
  agreed(stage.screens.map(({ sums, ended }) => [sums[2], ended[2]]));
});

test("판이 열리는 박자의 앞뒤 어디에서 와도 모든 창의 열과 합이 같고, 두 박자 앞까지 온 사람만 선다", () => {
  // 첫 판은 판 머리가 닿은 박자에, 둘째 판은 판 머리가 적은 박자에 열린다.
  for (const number of [1, 2]) {
    const probe = new Stage(2, { delay: 1 });
    probe.arrange = crownAi;
    probe.toRound(number);
    const opens = probe.room.now;
    for (let before = Math.min(4, opens); before >= -3; before--) {
      const stage = new Stage(2, { delay: 1 });
      stage.arrange = crownAi;
      stage.tick(opens - before);
      const late = stage.enter("late");
      stage.until(() => stage.screens.every(({ path }) => path.play && path.play.number > number));
      const stands = before >= 2;
      assert.equal(late.rows[number] !== undefined, stands, `${number}판의 ${before}박자 앞`);
      assert.deepEqual(agreed(stage.screens.filter(({ rows }) => rows[number]).map(({ rows }) => rows[number]!.length)), stands ? 3 : 2);
      for (const each of [number, number + 1]) agreed(stage.screens.filter(({ sums }) => sums[each]).map(({ sums, opened }) => [sums[each], opened[each]]));
      agreed(stage.screens.map(({ rows }) => rows[number + 1]));
    }
  }
});

test("사람인 1등만 점수와 연승을 안고 시작하고, 이기는 동안 쌓이다 지면 0이 된다", () => {
  const stage = new Stage(2);
  const starts: number[][][] = [];
  const winners = [0, 0, 0, 1, 1, 0];
  stage.arrange = (play) => {
    if (play === stage.screens[0]!.path.play) starts.push(carriedIn(play));
    crownSeat(winners[play.number - 1]!)(play);
  };
  stage.toRound(winners.length);
  const at = (seat: number, carried: number, streak: number) => nobody.map((none, id) => (id === seat ? [carried, streak] : none));
  assert.deepEqual(starts, [nobody, at(0, 20, 1), at(0, 40, 2), at(0, 60, 3), at(1, 20, 1), at(1, 40, 2)]);
  const { results } = stage.screens[1]!;
  assert.deepEqual([3, 4].map((number) => results[number]!.lines.slice(0, 2).map(({ name, score, streak }) => [name, score, streak])), [
    [["player-0", 60, 3], ["player-1", 0, 0]],
    // 안고 있던 점수로 진 사람은 그 점수가 결과에 남고, 다음 판은 0에서 시작한다.
    [["player-1", 20, 1], ["player-0", 60, 0]],
  ]);
});

test("내 최고 점수는 이겨서 안고 간 점수까지 치고, 져서 0이 된 뒤에도 남는다", () => {
  const stage = new Stage(2);
  const winners = [0, 0, 1, 1, 1, 1, 0];
  stage.arrange = (play) => crownSeat(winners[play.number - 1]!)(play);
  stage.toRound(winners.length);
  const bests = stage.screens.map(({ results }) => {
    let best = 0;
    return Object.values(results).map((result) => (best = bestWith(result, best)));
  });
  // 자리 0은 20, 40으로 이기다 안고 있던 40으로 지고, 그 뒤로는 0점이다.
  assert.deepEqual(bests, [[20, 40, 40, 40, 40, 40], [0, 0, 20, 40, 60, 80]]);
  // 뛰지 않은 판의 결과로는 바뀌지 않는다.
  const late = stage.enter("late");
  stage.until(() => late.path.result !== null);
  assert.equal(bestWith(late.path.result!, 7), 7);
});

for (const [name, arrange, ranks] of [["AI가 1등인", crownAi, [1, 10]], ["1등이 없는", crownNobody, [2, 2]]] as const) {
  test(`${name} 판 뒤에는 아무도 안고 가지 않는다`, () => {
    const stage = new Stage(2);
    stage.arrange = (play) => (play.number === 1 ? crownSeat(1) : arrange)(play);
    stage.toRound(2);
    assert.deepEqual(carriedIn(stage.screens[0]!.path.play!)[1], [20, 1]);
    stage.toEnd();
    const { streak, winner, lines } = stage.screens[0]!.path.play!.next!;
    assert.deepEqual([streak, winner, lines[0]!.rank, lines[1]!.rank, lines[0]!.who], [0, 0, ...ranks, RUNNERS + 7]);
    stage.toRound(3);
    for (const { path } of stage.screens) assert.deepEqual(carriedIn(path.play!), nobody);
  });
}

test("1등이 나간 자리에 새로 앉은 사람은 물려받지 않고, 나갔다 그 자리에 돌아온 1등은 안고 간다", () => {
  for (const [login, carried] of [["other", [0, 0]], ["player-1", [20, 1]]] as const) {
    const stage = new Stage(2);
    stage.arrange = crownSeat(1);
    stage.toRound(1);
    stage.toEnd();
    stage.tick(3);
    stage.leave(stage.screens[1]!);
    stage.tick(2);
    assert.equal(stage.enter(login).window.me, 1);
    stage.toRound(2);
    for (const { path } of stage.screens) assert.deepEqual(carriedIn(path.play!)[1], carried);
  }
});

test("사람이 모두 탈락해도 판은 이어져 같은 결과로 끝나고, 다음 판이 열린다", () => {
  const stage = new Stage(2);
  stage.toRound(1);
  stage.until(() => stage.screens.every(({ path }) => path.play!.me.rank !== null));
  const steps = stage.screens[0]!.path.play!.firm.steps;
  assert.equal(stage.screens[0]!.path.play!.next, null);
  stage.toRound(2);
  const { sums } = agreed(stage.screens.map(({ sums, ended }) => ({ sums, ended })));
  assert.ok(sums[1]!.length > steps + 30);
});

test("AI의 이름은 판마다 바뀌고 온 때와 상관없이 모든 창에서 같다", () => {
  const stage = new Stage(1);
  stage.arrange = crownAi;
  stage.toRound(1);
  stage.tick(5);
  stage.enter("late");
  stage.toRound(4);
  const names = [1, 2, 3].map((number) => agreed(stage.screens.map(({ results }) => results[number]!.lines.filter(({ streak }) => streak === null).map(({ name }) => name))));
  assert.deepEqual(names.map((each) => new Set(each).size), [9, 8, 8]);
  for (const each of names) assert.ok(each.every((name) => AI_NAMES.includes(name)));
  assert.equal(new Set(names.map((each) => [...each].sort().join())).size, 3);
});

test("사람의 생김새는 방에 있는 동안 그대로고, 결과의 생김새는 판의 것과 같다", () => {
  const stage = new Stage(3);
  stage.arrange = crownAi;
  stage.toRound(1);
  const lookOfLast = () => agreed(stage.screens.map(({ path }) => path.play!.firm.round.runners.find((r) => r.seat === 2)!.look));
  const look = lookOfLast();
  stage.leave(stage.screens[1]!);
  stage.toRound(2);
  assert.equal(lookOfLast(), look);
  const { path } = stage.screens[0]!;
  const { round } = path.play!.firm;
  stage.toEnd();
  assert.deepEqual(path.result!.lines.map((line) => line.look), path.play!.next!.lines.map(({ who }) => round.runners.find((r) => (r.seat ?? RUNNERS + r.id - 2) === who)!.look));
});

test("달리다 나간 사람은 다음 걸음에 탈락하고, 그 자리에 새로 앉은 사람은 그 판을 뛰지 않는다", () => {
  const stage = new Stage(3);
  stage.toRound(1);
  stage.until(() => stage.screens[0]!.path.play!.firm.steps === 3);
  stage.leave(stage.screens[1]!);
  const other = stage.enter("other");
  assert.equal(other.window.me, 1);
  stage.until(() => stage.screens[0]!.path.play!.firm.steps === 4);
  for (const { path } of stage.screens) if (path !== other.path) assert.deepEqual(path.play!.firm.round.runners.slice(0, 3).map((r) => r.rank), [null, 10, null]);
  assert.equal(other.path.play, null);
});

test("판 도중에 나간 사람의 이름은 뛰던 창에만 보이고, 늦게 온 창에서는 비고 새로 앉은 사람의 이름이 보이지 않는다", () => {
  const stage = new Stage(3);
  stage.toRound(1);
  stage.tick(25);
  stage.leave(stage.screens[1]!);
  const other = stage.enter("other");
  stage.toEnd();
  stage.tick(2);
  const people = (screen: Screen) => screen.path.result!.lines.filter(({ streak }) => streak !== null).map(({ name }) => name).sort();
  assert.deepEqual(people(stage.screens[0]!), ["player-0", "player-1", "player-2"]);
  assert.deepEqual(people(other), ["", "player-0", "player-2"]);
  assert.ok(other.path.result!.lines.every((line) => !line.mine));
});

// 판 머리를 쓰지 못하는 창으로 만들고, 쓰려 한 박자를 적는다.
function mute(stage: Stage, screen: Screen) {
  const tried: number[] = [];
  screen.window.setShared = (key) => {
    if (key === HEADER_KEY) tried.push(stage.room.now);
    return { sent: true };
  };
  return tried;
}
const headersIn = (stage: Stage) => stage.room.log.flatMap(({ tick, told }) => told.filter((each) => each.name === "shared" && each.key === HEADER_KEY).map(() => tick));

test("판 머리는 방장이 먼저 쓰고, 닿지 않으면 자리 번호의 차례로 다섯 박자씩 뒤에 쓴다. 내용은 누가 써도 같다", () => {
  for (const muted of [0, 1, 2]) {
    const stage = new Stage(3);
    stage.arrange = crownSeat(2);
    stage.toRound(1);
    const tried = stage.screens.slice(0, muted).map((screen) => mute(stage, screen));
    stage.toEnd();
    const end = stage.room.now;
    stage.toRound(2);
    assert.deepEqual(tried, Array.from({ length: muted }, (_, i) => [end + i * 5]));
    // 쓴 다음 박자에 닿고, 한 번만 쓴다.
    assert.deepEqual(headersIn(stage).filter((tick) => tick >= end), [end + muted * 5 + 1]);
    assert.equal(String(stage.screens[0]!.window.shared[HEADER_KEY]), stage.screens[0]!.ended[1]);
    assert.equal(stage.room.now, end + RESULT_TICKS);
  }
});

test("판 도중에 나간 사람은 쓰는 차례에 세지 않는다", () => {
  const stage = new Stage(3);
  stage.toRound(1);
  stage.tick(5);
  stage.leave(stage.screens[1]!);
  stage.enter("other");
  mute(stage, stage.screens[0]!);
  stage.toEnd();
  const end = stage.room.now;
  stage.toRound(2);
  assert.deepEqual(headersIn(stage).filter((tick) => tick >= end), [end + 6]);
});

test("첫 판도 방장이 쓰지 못하면 다음 차례가 열고, 판이 끝난 뒤 방장이 나가면 새 방장이 바로 쓴다", () => {
  const stage = new Stage(3);
  mute(stage, stage.screens[0]!);
  stage.toRound(1);
  // 첫 박자에 방이 빈 것을 보고 다섯 박자 뒤에 쓴다.
  assert.equal(stage.room.now, 7);
  stage.arrange = crownAi;
  for (const { path } of stage.screens) crownAi(path.play!);
  stage.toEnd();
  const end = stage.room.now;
  stage.leave(stage.screens[0]!);
  stage.toRound(2);
  assert.deepEqual(headersIn(stage).filter((tick) => tick >= end), [end + 2]);
});

test("방의 씨앗은 방장이 한 번 쓰고, 쓰기 전에 방장이 나가면 새 방장이 쓴다", () => {
  const stage = new Stage(2, { shared: {} });
  const [first] = stage.screens as [Screen];
  let tried = 0;
  first.window.setShared = () => {
    tried++;
    return { sent: true };
  };
  stage.tick(3);
  assert.deepEqual([tried, seedsIn(stage).length], [1, 0]);
  stage.leave(first);
  stage.toRound(1);
  assert.equal(seedsIn(stage).length, 1);
  assert.notEqual(readRoom(stage.screens[0]!.window.shared[ROOM_KEY]), null);
});

test("방이 거절한 판 머리는 다음 박자에 다시 쓴다", () => {
  const { warn } = console;
  console.warn = () => {};
  const stage = new Stage(1);
  stage.arrange = crownAi;
  stage.toRound(1);
  const { window } = stage.screens[0]!;
  const write = window.setShared.bind(window);
  window.setShared = () => {
    window.setShared = write;
    return { sent: false, reason: "rate_limited" };
  };
  stage.toRound(2);
  console.warn = warn;
  assert.equal(headersIn(stage).length, 2);
});

// 남이 꾸며 보낸 판 머리
const forge = (stage: Stage, value: unknown) => stage.room.tell({ name: "shared", key: HEADER_KEY, value });

test("여는 박자 앞에 모양이 틀린 판 머리가 와도 받아 둔 판 머리의 판이 제때 열린다", () => {
  const stage = new Stage(2);
  stage.arrange = crownAi;
  stage.toRound(1);
  stage.toEnd();
  const opens = stage.room.now + RESULT_TICKS;
  stage.tick(10);
  for (const wrong of [new Uint8Array(3), "판", writeHeader({ ...FIRST, number: 2 }).slice(1)]) forge(stage, wrong);
  stage.tick();
  assert.equal(stage.screens[0]!.path.result!.lines.length, RUNNERS);
  stage.toRound(2);
  assert.equal(stage.room.now, opens);
  agreed(stage.screens.map(({ rows }) => rows[2]));
});

test("여는 박자 앞에 같은 번호의 다른 판 머리가 오면 모두 뒤에 온 것을 따라, 그 뒤에 온 창과 같은 박자에 같은 판을 연다", () => {
  const stage = new Stage(2);
  stage.arrange = crownAi;
  stage.toEnd();
  stage.tick(10);
  const opens = stage.room.now + 60;
  forge(stage, writeHeader({ ...FIRST, number: 2, opensAt: opens }));
  stage.tick();
  stage.enter("late");
  stage.toRound(2);
  assert.equal(stage.room.now, opens);
  assert.equal(agreed(stage.screens.map(({ rows, opened }) => ({ row: rows[2], at: opened[2] }))).row!.length, 3);
});

test("판이 열린 뒤에 같은 번호로 여는 박자를 뒤로 둔 판 머리가 와도 판은 이어지고, 그 뒤에 온 창과 다시 붙은 창은 안내를 보다 다음 판에 선다", () => {
  for (const wait of [5, 30]) {
    const stage = new Stage(3);
    stage.toRound(1);
    stage.tick(30);
    const [gone, stays, cut] = stage.screens as [Screen, Screen, Screen];
    stage.leave(gone);
    stage.drop(cut);
    stage.tick(3);
    const { play } = stays.path;
    forge(stage, writeHeader({ ...FIRST, opensAt: stage.room.now + wait }));
    stage.tick();
    // 가장 작은 자리에 앉는다.
    const late = stage.enter("late");
    assert.equal(late.window.me, 0);
    warned(() => stage.room.rejoin(cut.window));
    stage.tick(wait + 40);
    assert.ok(stays.path.play === play, `여는 박자 ${wait}박자 뒤`);
    assert.deepEqual([late, cut].map(({ path }) => [path.play, path.result]), [[null, null], [null, null]]);
    stage.toRound(2);
    assert.equal(headersIn(stage).length, 3);
    stage.until(() => stage.screens.every(({ ended }) => ended[2]));
    assert.equal(agreed(stage.screens.map(({ rows, sums, ended }) => ({ row: rows[2], sums: sums[2], ended: ended[2] }))).row!.length, 3);
  }
});

test("더 새 판 번호는 하던 판을 버리고 따르고, 옛 판 번호와 같은 내용은 버린다", () => {
  const stage = new Stage(2);
  stage.arrange = crownAi;
  stage.toRound(3);
  stage.arrange = () => {};
  const plays = stage.screens.map(({ path }) => path.play);
  const { shared } = stage.screens[0]!.window;
  const held = shared[HEADER_KEY];
  for (const old of [writeHeader({ ...FIRST, number: 2, opensAt: stage.room.now + 5 }), writeHeader({ ...FIRST, number: 3 + 32640, opensAt: 0 }), held]) forge(stage, old);
  stage.tick(10);
  stage.screens.forEach(({ path }, i) => assert.equal(path.play, plays[i]));
  forge(stage, writeHeader({ ...FIRST, number: 3 + 32639, opensAt: stage.room.now }));
  stage.toRound(3 + 32639);
  agreed(stage.screens.map(({ rows }) => rows[3 + 32639]));
});

test("박자 번호가 32768을 지나고 한 바퀴 넘게 돈 방에서도 오래 있던 사람과 그때 온 사람이 같은 판에 선다", () => {
  const stage = new Stage(1);
  stage.arrange = crownAi;
  for (const now of [33000, 65536 + 33000]) {
    stage.tick(now - stage.room.now);
    stage.toEnd();
    const number = stage.screens[0]!.path.play!.number + 1;
    const late = stage.enter("late");
    stage.toRound(number);
    stage.until(() => stage.screens.every(({ ended }) => ended[number]));
    assert.equal(agreed(stage.screens.map(({ rows }) => rows[number]!.length)), 2);
    agreed(stage.screens.map(({ sums, ended }) => [sums[number], ended[number]]));
    stage.leave(late);
  }
});

test("박자 번호와 판 번호가 한 바퀴 돌아도 판이 이어지고, 늦게 온 창도 같은 이름을 본다", () => {
  const firstTick = 65536 - 100;
  const shared = { [ROOM_KEY]: writeRoom(SEED), [HEADER_KEY]: writeHeader({ ...FIRST, number: 65278, opensAt: firstTick + 5 }) };
  const stage = new Stage(2, { firstTick, shared });
  stage.arrange = crownSeat(1);
  stage.toRound(65279);
  stage.toEnd();
  stage.tick(2);
  const late = stage.enter("late");
  assert.equal(late.path.result!.number, 65279);
  assert.deepEqual(late.path.result!.lines.map(({ mine, ...line }) => line), stage.screens[0]!.path.result!.lines.map(({ mine, ...line }) => line));
  stage.toRound(0);
  assert.deepEqual(carriedIn(late.path.play!)[1], [40, 2]);
  stage.toRound(2);
  const { opened } = stage.screens[0]!;
  assert.deepEqual(agreed(stage.screens.map((each) => [0, 1, 2].map((number) => each.opened[number]))), [0, 1, 2].map((number) => opened[number]));
  agreed(stage.screens.map(({ sums }) => [sums[0], sums[1]]));
});

test("출발까지 남은 초는 첫 판, 이어지는 판, 다시 붙은 뒤의 판, 박자 번호가 도는 판에서 모두 2가 열 박자, 1이 열 박자다", () => {
  for (const firstTick of [100, 65536 - 15]) {
    const shared = { [ROOM_KEY]: writeRoom(SEED), [HEADER_KEY]: writeHeader({ ...FIRST, opensAt: firstTick + 5 }) };
    const stage = new Stage(2, { firstTick, shared });
    const [stays, cut] = stage.screens as [Screen, Screen];
    stage.arrange = crownAi;
    const { warn } = console;
    console.warn = () => {};
    for (const number of [1, 2, 3]) {
      stage.toRound(number);
      const seen = stage.screens.map(() => [] as number[]);
      for (let i = 0; i < 20; i++) {
        stage.screens.forEach(({ path }, s) => seen[s]!.push(path.secondsToStart(0)));
        stage.tick();
      }
      assert.deepEqual(agreed(seen), [...Array(10).fill(2), ...Array(10).fill(1)], `${firstTick}부터 ${number}판`);
      if (number !== 2) continue;
      stage.drop(cut);
      stage.tick(3);
      stage.room.rejoin(cut.window);
    }
    console.warn = warn;
    // 방은 붙을 때만 syncTick을 바꾼다.
    assert.equal(stays.window.syncTick, firstTick);
  }
});

// 하는 동안 콘솔에 남은 경고
function warned(act: () => void) {
  const { warn } = console;
  const lines: string[] = [];
  console.warn = (line: string) => lines.push(line);
  try {
    act();
  } finally {
    console.warn = warn;
  }
  return lines;
}
const byteIn = (stage: Stage, seat: number) => readState(stage.screens[0]!.window.states[seat]?.[0])?.roundByte;
// 판이 열린 뒤 step걸음까지
function toStep(stage: Stage, step: number) {
  stage.toRound(1);
  stage.until(() => stage.screens[0]!.path.play!.firm.steps === step);
}

test("판이 도는 중에 끊겼다 이으면 다시 붙는 중, 안내, 결과, 다음 판의 차례로 가고, 남의 화면에서는 다음 걸음에 탈락한다", () => {
  const stage = new Stage(2);
  toStep(stage, 5);
  const [stays, cut] = stage.screens as [Screen, Screen];
  stage.drop(cut);
  assert.ok(cut.path.away && !stays.path.away);
  assert.equal(cut.path.ask(((cut.path.play!.me.dir + 1) % 4) as Dir), false);
  // 끊긴 동안에도 앞섬을 재는 신호를 쓴다.
  cut.path.look(1e6, 0.1, false);
  stage.until(() => stays.path.play!.firm.steps === 6);
  assert.deepEqual(stays.path.play!.firm.round.runners.slice(0, 2).map((r) => r.rank), [null, 10]);
  stage.tick(20);
  const lines = warned(() => stage.room.rejoin(cut.window));
  assert.equal(lines.length, 1);
  assert.deepEqual([cut.path.away, cut.path.play, cut.path.result], [false, null, null]);
  stage.tick(3);
  assert.equal(byteIn(stage, 1), 0);
  stage.toEnd();
  stage.tick(2);
  assert.deepEqual(cut.path.result!.lines.filter((line) => line.mine).map(({ name }) => name), ["player-1"]);
  stage.toRound(2);
  assert.equal(stays.opened[2]! - 20 - Math.ceil((stays.sums[1]!.length * 10) / 6) - RESULT_TICKS, stays.opened[1]);
  stage.until(() => stage.screens.every(({ ended }) => ended[2]));
  assert.equal(agreed(stage.screens.map(({ rows, sums, ended }) => ({ row: rows[2]!.map(({ login }) => login), sums: sums[2], ended: ended[2] }))).row.length, 2);
});

for (const told of [true, false]) {
  test(`결과가 보이는 동안 끊겼다 여는 박자의 앞뒤에 붙어도 모든 창의 열이 같다. 방이 끊긴 것을 ${told ? "알았을" : "몰랐을"} 때`, () => {
    for (let before = 5; before >= -2; before--) {
      const stage = new Stage(3);
      stage.arrange = crownAi;
      stage.toRound(1);
      stage.toEnd();
      const cut = stage.screens[1]!;
      stage.tick(10);
      stage.drop(cut, told);
      stage.tick(RESULT_TICKS - 10 - before);
      const lines = warned(() => stage.room.rejoin(cut.window));
      assert.equal(lines.length, 1);
      assert.equal(cut.path.result !== null, before > 0);
      stage.until(() => [stage.screens[0]!, stage.screens[2]!].every(({ path }) => path.play!.number === 2 && path.play!.next));
      const stands = before >= 2;
      assert.equal(cut.rows[2] !== undefined, stands, `${before}박자 앞`);
      // 방이 몰랐으면 남의 열에는 그대로 들어 있고, 그 캐릭터는 곧게 달린다.
      assert.equal(agreed(stage.screens.filter(({ rows }) => rows[2]).map(({ rows }) => rows[2]!.map(({ login }) => login))).length, stands || !told ? 3 : 2);
      agreed(stage.screens.filter(({ rows }) => rows[2]).map(({ sums, ended }) => [sums[2], ended[2]]));
      stage.toRound(3);
      assert.equal(agreed(stage.screens.map(({ rows }) => rows[3]!.length)), 3);
    }
  });

  test(`혼자인 방에서 판이 도는 중에 끊겼다 돌아오거나 새 페이지로 오면 1초 뒤 새 판이 열린다. 방이 끊긴 것을 ${told ? "알았을" : "몰랐을"} 때`, () => {
    for (const fresh of [false, true]) {
      const stage = new Stage(1);
      toStep(stage, 5);
      const [screen] = stage.screens as [Screen];
      if (fresh) stage.die(screen, told);
      else stage.drop(screen, told);
      stage.tick(50);
      const lines = warned(() => (fresh ? stage.revisit(0) : stage.room.rejoin(screen.window)));
      assert.equal(lines.length, 1);
      const back = stage.room.now;
      assert.equal(stage.screens[0]!.path.result, null);
      stage.toRound(2);
      // 내놓은 값이 돌아온 뒤 열 박자를 센다.
      assert.ok(stage.room.now - back >= 11 && stage.room.now - back <= 13, `${stage.room.now - back}`);
    }
  });
}

test("두 창이 함께 끊겼다 3초 안에 돌아오면 둘 다 선다", () => {
  for (const apart of [0, 1, 5, 10, 12, 30]) {
    const stage = new Stage(2);
    toStep(stage, 5);
    for (const screen of stage.screens) stage.drop(screen);
    stage.tick(20);
    warned(() => {
      stage.room.rejoin(stage.screens[1]!.window);
      stage.tick(apart);
      stage.room.rejoin(stage.screens[0]!.window);
    });
    const { opened } = stage.screens[0]!;
    stage.toRound(2);
    assert.equal(agreed(stage.screens.map(({ rows }) => rows[2]!.length)), 2, `${apart}박자 사이`);
    agreed(stage.screens.map(({ opened }) => opened[2]));
    assert.ok(opened[2]!);
  }
});

test("뛰던 사람이 모두 나가고 기다리던 사람만 남으면 1초 뒤 새 판 하나가 열린다", () => {
  for (const guests of [1, 2]) {
    const stage = new Stage(1);
    toStep(stage, 3);
    const [runner] = stage.screens as [Screen];
    for (let i = 0; i < guests; i++) stage.enter(`guest-${i}`);
    stage.tick(30);
    const from = headersIn(stage).length;
    stage.leave(runner);
    const left = stage.room.now;
    stage.toRound(2);
    assert.ok(stage.room.now - left >= 10 && stage.room.now - left <= 12, `${stage.room.now - left}`);
    assert.equal(agreed(stage.screens.map(({ rows }) => rows[2]!.length)), guests);
    stage.tick(30);
    assert.equal(headersIn(stage).length - from, 1);
    assert.deepEqual(carriedIn(stage.screens[0]!.path.play!), nobody);
  }
});

test("뛰던 사람이 끊긴 채 돌아오지 않아도 기다리던 사람이 새 판을 연다", () => {
  const stage = new Stage(1);
  toStep(stage, 3);
  const [runner] = stage.screens as [Screen];
  const guest = stage.enter("guest");
  stage.tick(5);
  stage.drop(runner);
  const cutAt = stage.room.now;
  stage.until(() => guest.path.play !== null);
  assert.deepEqual([guest.path.play!.number, guest.path.play!.row.length], [2, 1]);
  assert.ok(stage.room.now - cutAt <= 10 + 30 + 2, `${stage.room.now - cutAt}`);
});

test("혼자 결과를 보다 끊겨 여는 박자가 지난 뒤에 붙어도 새 판이 열린다", () => {
  const stage = new Stage(1);
  stage.arrange = crownAi;
  stage.toEnd();
  stage.tick(5);
  const [screen] = stage.screens as [Screen];
  stage.drop(screen);
  stage.tick(RESULT_TICKS + 10);
  warned(() => stage.room.rejoin(screen.window));
  const back = stage.room.now;
  stage.toRound(3);
  assert.ok(stage.room.now - back <= 13, `${stage.room.now - back}`);
});

test("박자가 밀렸다 깬 창이 옛 판 머리를 써도, 그 사이 남이 연 판은 버려지지 않고 그 창도 같은 판을 뛴다", () => {
  for (const held of [30, 50, 80, 120]) {
    const stage = new Stage(1, { delay: 1 });
    toStep(stage, 5);
    const [stalled] = stage.screens as [Screen];
    stage.drop(stalled);
    stage.tick(20);
    warned(() => stage.room.rejoin(stalled.window));
    stage.tick(3);
    stage.hold(stalled);
    stage.tick(5);
    const guest = stage.enter("guest");
    stage.tick(held - 5);
    const { play } = guest.path;
    assert.equal(play!.number, 2);
    stage.wake(stalled);
    stage.tick(10);
    assert.ok(guest.path.play === play, `${held}박자 밀림`);
    // 옛 판 머리가 실제로 닿았다.
    assert.equal(headersIn(stage).length, 3);
    const late = stage.enter("late");
    stage.until(() => [stalled, guest].every(({ ended }) => ended[2]));
    agreed([stalled, guest].map(({ rows, sums, ended }) => [rows[2], sums[2], ended[2]]));
    assert.equal(late.rows[2], undefined);
    stage.toRound(3);
    assert.equal(agreed(stage.screens.map(({ rows }) => rows[3]!.length)), 3);
  }
});

test("방장이 쓴 판 머리가 5초, 8초 뒤에 닿아도 그 사이 뒤에 온 창이 연 판은 버려지지 않는다. 첫 판도 같다", () => {
  for (const number of [1, 2]) {
    for (const late of [50, 80]) {
      const stage = new Stage(1);
      const [slow] = stage.screens as [Screen];
      if (number === 2) {
        toStep(stage, 5);
        stage.drop(slow);
        stage.tick(20);
        warned(() => stage.room.rejoin(slow.window));
      }
      const wrote: Uint8Array[] = [];
      slow.window.setShared = (_key, value) => {
        wrote.push(value);
        return { sent: true };
      };
      stage.tick(3);
      const other = stage.enter("other");
      stage.until(() => wrote.length > 0);
      stage.tick(late);
      const plays = [slow, other].map(({ path }) => path.play!);
      assert.deepEqual(plays.map((play) => play.number), [number, number]);
      assert.notDeepEqual(wrote, [other.window.shared[HEADER_KEY]]);
      forge(stage, wrote[0]);
      stage.tick(2);
      const guest = stage.enter("guest");
      stage.tick(20);
      assert.ok([slow, other].every(({ path }, i) => path.play === plays[i]), `${number}판, ${late}박자`);
      assert.equal(guest.path.play, null);
      stage.toRound(number + 1);
      assert.equal(agreed(stage.screens.map(({ rows }) => rows[number + 1]!.length)), 3);
    }
  }
});

test("합이 다르면 자리 번호가 가장 작은 사람과 다른 창만 판을 내놓고 안내를 보다 다음 판에 선다", () => {
  for (const [wrong, gaveUp] of [[2, [2]], [0, [1, 2]]] as const) {
    const stage = new Stage(3);
    toStep(stage, 10);
    stage.screens[wrong]!.path.play!.firm.round.runners[0]!.crashes++;
    const lines = warned(() => {
      stage.until(() => stage.screens.some(({ path }) => !path.play));
      assert.ok(stage.screens[0]!.path.play!.firm.steps < 40);
      stage.toRound(2);
    });
    assert.equal(lines.length, gaveUp.length);
    assert.ok(lines.every((line) => line.includes("걸음 30의 합이 자리 0의 것과 다르다")));
    assert.deepEqual([0, 1, 2].filter((seat) => !stage.screens[seat]!.ended[1]), gaveUp);
    stage.until(() => stage.screens.every(({ ended }) => ended[2]));
    assert.equal(agreed(stage.screens.map(({ rows, sums, ended }) => ({ row: rows[2], sums: sums[2], ended: ended[2] }))).row!.length, 3);
  }
});

test("판을 가진 사람이 있는 방에 새 페이지로 돌아온 사람은 안내를 보고, 판은 그대로 이어진다", () => {
  const stage = new Stage(2);
  toStep(stage, 5);
  const { play } = stage.screens[1]!.path;
  const [dead] = stage.screens as [Screen];
  stage.die(dead, false);
  let back: Screen | undefined;
  warned(() => (back = stage.revisit(0)));
  stage.tick(60);
  assert.deepEqual([back!.path.play, back!.path.result], [null, null]);
  assert.equal(stage.screens[0]!.path.play, play);
  assert.equal(byteIn(stage, 0), 0);
});

test("왕복이 10박자보다 길어도 판을 가진 창은 제 판을 버리지 않는다", () => {
  const stage = new Stage(1, { delay: 15 });
  stage.toEnd();
  assert.equal(stage.screens[0]!.path.play!.number, 1);
  assert.equal(headersIn(stage).length, 1);
});

test("가장 긴 판이 끝날 때까지 새 판 머리가 없으면, 판을 가졌다고 꾸민 사람이 있어도 새 판을 연다", () => {
  const stage = new Stage(1);
  toStep(stage, 1);
  const [runner] = stage.screens as [Screen];
  const { opened } = runner;
  stage.enter("guest");
  stage.leave(runner);
  const liar = stage.room.enter("liar");
  liar.set(0, writeState({ roundByte: roundByteOf(1), sent: 1, checked: 0, checksum: 0, start: null, first: 0, inputs: [] }));
  stage.tick(4440);
  assert.equal(stage.screens[0]!.path.play, null);
  stage.toRound(2);
  assert.ok(stage.room.now - opened[1]! <= 4415 + 50 + 13);
});

test("방이 닫히면 판과 결과를 거두고 로그를 한 번 남긴다", () => {
  for (const ended of [false, true]) {
    const stage = new Stage(1);
    if (ended) stage.arrange = crownAi;
    toStep(stage, 1);
    const [{ window, path }] = stage.screens as [Screen];
    assert.equal(path.result !== null, ended);
    assert.deepEqual(warned(() => window.close("idle")), ["방이 닫혔다: idle"]);
    assert.deepEqual([path.play, path.result, path.ask(0)], [null, null, false]);
  }
});

test("끊기지 않는 창이 뛰는 방에 다른 창이 마구 들고 나고 끊겨도 판은 하나도 버려지지 않고 창마다 같다", () => {
  warned(() => {
    for (let seed = 1; seed <= 12; seed++) {
      const next = randomFrom(seed);
      const random = () => next(1000) / 1000;
      const stage = new Stage(1, { delay: 1 + Math.floor(random() * 5) });
      const [stays] = stage.screens as [Screen];
      const seen = [stays];
      const offline = new Set<Screen>();
      const rounds: Play[] = [];
      while (rounds.length < 8) {
        const others = stage.screens.filter((screen) => screen !== stays);
        const one = others[Math.floor(random() * others.length)];
        const dice = random();
        if (dice < 0.04 && stage.screens.length < 6) seen.push(stage.enter(`new-${seen.length}`));
        else if (one && offline.has(one)) {
          if (dice > 0.9) {
            offline.delete(one);
            stage.room.rejoin(one.window);
          }
        } else if (one && dice < 0.06) stage.leave(one);
        else if (one && dice < 0.09) {
          offline.add(one);
          stage.drop(one, random() < 0.5);
        } else if (one && dice < 0.1) {
          stage.die(one, random() < 0.5);
          seen.push(stage.revisit(one.window.me));
        }
        const before = stays.path.play;
        stage.tick();
        const { play } = stays.path;
        if (play && play !== before) {
          assert.ok(!before || before.next, `씨앗 ${seed}의 ${before?.number}판이 버려졌다`);
          rounds.push(play);
        }
        if (play?.firm.steps === 35) crownAi(play);
        for (const { path } of seen) if (path.play && path.play !== play && path.play.firm.steps === 35) crownAi(path.play);
      }
      for (const { number } of rounds.slice(0, -1)) {
        const stood = seen.filter(({ ended }) => ended[number]);
        agreed(stood.map(({ rows, sums, ended }) => ({ row: rows[number]!.map(({ login }) => login), sums: sums[number], ended: ended[number] })));
      }
    }
  });
});
