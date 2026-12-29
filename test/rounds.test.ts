import assert from "node:assert/strict";
import test from "node:test";
import { FirmRound, goneBy, type States } from "../src/firm.ts";
import { bestWith } from "../src/news.ts";
import { RoundPath, type Play, type Player, type Result } from "../src/path.ts";
import { ahead, randomFrom, type Dir } from "../src/round.ts";
import { firstOf } from "../src/spectate.ts";
import { Trails } from "../src/trails.ts";
import { AI_NAMES, ASK_AGAIN_TICKS, GRID_CELLS, KEEP_OPEN_TICKS, LEAD_MARGIN_MS, RUNNERS } from "../src/tuning.ts";
import {
  HEADER_KEY, isPrivateRoom, readEvent, readHeader, readRecord, readRoom, readState, ROOM_KEY, roundByteOf, shorten, writeAsk, writeHeader, writeParts, writeRecord,
  writeRoom, writeState, type RoundHeader, type RoundRecord,
} from "../src/values.ts";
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
  // 판마다 굳은 판이 걸음마다 간 길
  trails: Record<number, Trails>;
  // 판마다 걸음마다의 나간 사람
  gone: Record<number, number[][]>;
  // 받아 지켜본 판마다 passed가 불린 걸음과 그때의 합과 나간 사람
  watched: Record<number, { from: number; steps: number[]; sums: number[]; gone: number[][] }>;
}

class Stage {
  readonly room: FakeRoom;
  screens: Screen[] = [];
  // 판이 열린 박자에 모든 창의 판에 똑같이 하는 일
  arrange: (play: Play) => void = () => {};
  // 박자가 밀린 창과 아직 받지 못한 묶음
  private readonly held = new Map<Screen, Bundle[]>();
  private readonly isPrivate: boolean | undefined;

  constructor(seats: number, options?: ConstructorParameters<typeof FakeRoom>[1], isPrivate?: boolean) {
    this.isPrivate = isPrivate;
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

  private receive({ window, path, opened, rows, sums, ended, results, trails, gone }: Screen, bundle: Bundle) {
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
      gone[play.number] = [];
      trails[play.number] = new Trails(play.firm.round, 0);
      this.arrange(play);
    } else if (play.firm.steps !== steps) {
      sums[play.number]!.push(play.firm.round.checksum());
      gone[play.number]!.push([...play.gone]);
      trails[play.number]!.settle(play.firm.round);
    }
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
    const path = new RoundPath(window, undefined, ({ number, gone, firm: { round, steps } }) => {
      const { watched, trails } = screen;
      if (steps === 0) {
        watched[number] = { from: this.room.now, steps: [], sums: [], gone: [] };
        trails[number] = new Trails(round, 0);
      } else trails[number]!.settle(round);
      watched[number]!.steps.push(steps);
      watched[number]!.sums.push(round.checksum());
      watched[number]!.gone.push([...gone]);
    }, this.isPrivate);
    const screen: Screen = { window, path, opened: {}, rows: {}, sums: {}, ended: {}, results: {}, trails: {}, gone: {}, watched: {} };
    return screen;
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
  const opens = stage.room.now + 45;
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

// 사람 seats명이 첫 판을 기다리는 비밀방. 방의 값이 닿은 뒤다.
function lobby(seats: number, options?: ConstructorParameters<typeof FakeRoom>[1]) {
  const stage = new Stage(seats, { shared: {}, ...options }, true);
  stage.tick(5);
  return stage;
}
// 말없이 끊긴 사람을 가진 사람으로 세는 42박자, 없다고 보는 10박자, 끊긴 사람을 기다리는 30박자, 오가는 몇 박자
const LONGEST_WAIT = 90;
const lobbies = (stage: Stage) => stage.screens.map(({ path }) => path.lobby);
const keepsIn = (stage: Stage) => stage.room.log.flatMap(({ tick, told }) => told.flatMap((each) => (each.name === "event" && String(each.value) === "0" ? [{ tick, sender: each.sender }] : [])));
// 창이 쓴 값(방의 값, 판 머리)을 방에 닿기 전에 붙든다.
function catchHeaders({ window }: Screen) {
  const caught: Uint8Array[] = [];
  window.setShared = (_key, value) => {
    caught.push(value);
    return { sent: true };
  };
  return caught;
}

test("비밀방은 방장이 시작하기 전에는 열리지 않고, 시작하면 방의 모두가 같은 판에 선다. 방장이 아닌 사람의 시작은 먹지 않는다", () => {
  for (const seats of [1, 3]) {
    const stage = new Stage(seats, { shared: {} }, true);
    // 방의 값이 오기 전에는 대기도 아니고 시작도 먹지 않는다.
    assert.ok(lobbies(stage).every((each) => each === null));
    stage.screens[0]!.path.start();
    stage.tick(5);
    assert.equal(seedsIn(stage).length, 1);
    assert.ok(isPrivateRoom(stage.screens[0]!.window.shared[ROOM_KEY]));
    const [host, ...guests] = stage.screens as [Screen, ...Screen[]];
    for (const { path } of guests) path.start();
    stage.tick(60);
    assert.deepEqual(lobbies(stage), ["host", "guest", "guest"].slice(0, seats));
    assert.ok(stage.screens.every(({ path }) => !path.play && !path.result && !path.late));
    assert.deepEqual(headersIn(stage), []);
    const { tick } = stage.room;
    host.path.start();
    stage.arrange = crownAi;
    stage.toRound(1);
    assert.ok(stage.room.now - tick <= 3);
    assert.equal(readHeader(host.window.shared[HEADER_KEY], tick)!.opensAt, tick);
    assert.ok(lobbies(stage).every((each) => each === null));
    stage.until(() => stage.screens.every(({ ended }) => ended[1]));
    assert.equal(agreed(stage.screens.map(({ opened, rows, sums, ended }) => ({ opened, rows, sums, ended }))).rows[1]!.length, seats);
    stage.toRound(2);
  }
});

test("시작을 거듭 눌러도 판 머리는 하나고, 판이 열린 뒤의 시작은 아무것도 하지 않는다", () => {
  const stage = lobby(2, { delay: 3 });
  const [{ window, path }] = stage.screens as [Screen];
  // 판 머리가 세 박자 늦게 닿는 동안에도 누른다.
  const caught = catchHeaders(stage.screens[0]!);
  for (let i = 0; i < 4; i++) {
    path.start();
    path.start();
    stage.tick();
  }
  assert.equal(caught.length, 1);
  forge(stage, caught[0]);
  stage.toRound(1);
  const { play } = path;
  path.start();
  stage.tick(20);
  assert.ok(path.play === play && caught.length === 1 && window.phase === "open");
});

test("방이 거절한 시작은 다음 박자부터 받을 때까지 다시 쓴다", () => {
  const stage = lobby(2);
  const [{ window, path }] = stage.screens as [Screen];
  const write = window.setShared.bind(window);
  let refusals = 0;
  window.setShared = (key, value) => (++refusals > 4 ? write(key, value) : { sent: false, reason: "rate_limited" });
  path.start();
  const lines = warned(() => stage.toRound(1));
  assert.deepEqual(lines, Array(4).fill("방에 보내지 못했다: rate_limited"));
  assert.equal(headersIn(stage).length, 1);
  assert.equal(agreed(stage.screens.map(({ rows }) => rows[1]!.length)), 2);
});

test("끊긴 동안의 시작과 닿지 못한 시작은 다시 붙으면 없던 것이 되고, 그때 방장인 사람이 다시 누르면 열린다", () => {
  for (const pressed of ["끊기기 전", "끊긴 동안"]) {
    for (const told of [true, false]) {
      const stage = lobby(2);
      const [first, second] = stage.screens as [Screen, Screen];
      const write = first.window.setShared;
      if (pressed === "끊기기 전") {
        catchHeaders(first);
        first.path.start();
        stage.tick();
      }
      stage.drop(first, told);
      if (pressed === "끊긴 동안") first.path.start();
      stage.tick(5);
      first.window.setShared = write;
      warned(() => stage.room.rejoin(first.window));
      stage.tick(30);
      assert.deepEqual(headersIn(stage), []);
      assert.deepEqual(lobbies(stage), told ? ["guest", "host"] : ["host", "guest"]);
      (told ? second : first).path.start();
      stage.toRound(1);
      assert.equal(agreed(stage.screens.map(({ rows }) => rows[1]!.length)), 2, `${pressed}, ${told}`);
    }
  }
});

test("비밀방을 만든 사람이 방의 값을 쓰기 전이나 쓴 값이 닿기 전에 끊겼다 다시 붙어도 비밀방이다", () => {
  for (const wrote of [false, true]) {
    const stage = new Stage(1, { shared: {} }, true);
    const [{ window }] = stage.screens as [Screen];
    const write = window.setShared;
    if (wrote) {
      const caught = catchHeaders(stage.screens[0]!);
      stage.tick();
      assert.equal(caught.length, 1);
    }
    stage.drop(stage.screens[0]!);
    stage.tick(5);
    assert.deepEqual(seedsIn(stage), []);
    window.setShared = write;
    warned(() => stage.room.rejoin(window));
    stage.tick(30);
    assert.ok(isPrivateRoom(window.shared[ROOM_KEY]));
    assert.deepEqual([lobbies(stage), headersIn(stage)], [["host"], []]);
  }
});

test("방장이 바뀌는 때에 둘이 시작해 판 머리가 둘이어도 모두 같은 판에 선다", () => {
  // apart: 둘째 판 머리가 첫째보다 몇 박자 늦게 닿는가
  for (const apart of [0, 1, 2, 10]) {
    for (const newFirst of [true, false]) {
      const stage = lobby(3);
      stage.arrange = crownAi;
      const [old, heir] = stage.screens as [Screen, Screen];
      const wrote = [catchHeaders(old), catchHeaders(heir)];
      old.path.start();
      stage.tick(2);
      stage.drop(old);
      stage.tick(2);
      heir.path.start();
      stage.tick(2);
      warned(() => stage.room.rejoin(old.window));
      stage.tick(3);
      const headers = wrote.map(([header]) => header!);
      assert.notDeepEqual(headers[0], headers[1]);
      if (newFirst) headers.reverse();
      forge(stage, headers[0]);
      stage.tick(apart);
      forge(stage, headers[1]);
      stage.tick(2);
      stage.enter("late");
      stage.until(() => stage.screens.slice(0, 3).every(({ ended }) => ended[1]));
      assert.equal(agreed(stage.screens.slice(0, 3).map(({ opened, rows, sums, ended }) => ({ opened, rows, sums, ended }))).rows[1]!.length, 3);
      stage.toRound(2);
    }
  }
});

test("대기하는 비밀방은 3분을 두어도 닫히지 않는다. 방장만 300박자마다 1바이트를 보낸다", () => {
  const stage = lobby(3);
  stage.tick(1800);
  assert.ok(stage.screens.every(({ window }) => window.phase === "open"));
  const keeps = keepsIn(stage);
  assert.ok(keeps.length === 6 && keeps.every(({ sender }) => sender === 0));
  assert.ok(keeps.every(({ tick }) => tick % KEEP_OPEN_TICKS === stage.room.delay));
  stage.screens[0]!.path.start();
  stage.toRound(1);
  stage.tick(400);
  assert.equal(keepsIn(stage).length, 6);
  // 보내지 않으면 흉내 방은 닫힌다.
  const silent = lobby(3);
  for (const { window } of silent.screens) window.send = () => ({ sent: true });
  const lines = warned(() => silent.tick(1200));
  assert.deepEqual(lines, Array(3).fill("방이 닫혔다: idle"));
});

test("기다리는 중에 방장이 나가거나 끊기면 다음 방장이 방을 열어 두는 것을 같은 박자에 잇고 시작할 수 있다", () => {
  // 박자 번호가 한 바퀴 돌아, 먼저 있던 창과 뒤에 온 창이 편 수가 다르다.
  for (const firstTick of [0, 65536 - 100]) {
    for (const how of ["나감", "끊김", "말없이 죽음"]) {
      const stage = lobby(1, { firstTick });
      const [host] = stage.screens as [Screen];
      stage.tick(200);
      const heir = stage.enter("heir");
      const third = stage.enter("third");
      stage.tick(600);
      assert.deepEqual(lobbies(stage), ["host", "guest", "guest"]);
      if (how === "나감") stage.leave(host);
      else if (how === "끊김") stage.drop(host);
      else {
        stage.die(host, false);
        // 방은 15초 뒤에 안다.
        stage.tick(150);
        stage.room.away(host.window.me);
      }
      stage.tick(1500);
      assert.deepEqual([heir, third].map(({ window, path }) => [window.phase, path.lobby]), [["open", "host"], ["open", "guest"]]);
      const keeps = keepsIn(stage);
      const at = keeps.findIndex(({ sender }) => sender !== 0);
      assert.ok(at > 0 && keeps.slice(at).length >= 4 && keeps.slice(at).every(({ sender }) => sender === heir.window.me));
      assert.ok(keeps.every(({ tick }) => tick % KEEP_OPEN_TICKS === stage.room.delay), JSON.stringify(keeps));
      third.path.start();
      stage.tick(10);
      assert.deepEqual(headersIn(stage), []);
      heir.path.start();
      stage.until(() => [heir, third].every(({ path }) => path.play?.number === 1));
      assert.equal(agreed([heir, third].map(({ rows }) => rows[1]!.length)), 2);
    }
  }
});

test("비밀방도 첫 판이 열린 뒤에는 공개 방과 같다. 온 사람은 기다리지 않고, 판을 가진 사람이 없으면 스스로 새 판을 연다", () => {
  const [open, closed] = [false, true].map((isPrivate) => {
    const stage = isPrivate ? lobby(2) : new Stage(2);
    if (isPrivate) stage.screens[0]!.path.start();
    stage.toRound(1);
    const from = stage.room.now;
    const seen = [...stage.screens];
    const heard: unknown[] = [];
    const go = (count: number) => {
      for (let i = 0; i < count; i++) {
        stage.tick();
        heard.push(seen.map(({ path: { play, result, late, lobby, watching } }) => [play?.number, result?.number, late, lobby, watching?.number]));
      }
    };
    go(30);
    seen.push(stage.enter("runs"));
    for (const { path } of stage.screens) path.start();
    go(40);
    // 뛰던 둘이 모두 나간다.
    for (const screen of stage.screens.slice(0, 2)) stage.leave(screen);
    go(40);
    const [guest] = stage.screens as [Screen];
    assert.equal(guest.path.play!.number, 2);
    stage.drop(guest);
    go(20);
    warned(() => stage.room.rejoin(guest.window));
    go(40);
    assert.equal(guest.path.play!.number, 3);
    stage.arrange = crownAi;
    crownAi(guest.path.play!);
    go(20);
    seen.push(stage.enter("result"));
    go(60);
    assert.equal(agreed(stage.screens.map(({ rows }) => rows[4]!.length)), 2);
    return { heard, opened: seen.map(({ opened }) => Object.entries(opened).map(([number, at]) => [number, at - from])) };
  }) as [unknown, unknown];
  assert.deepEqual(closed, open);
});

test("공개 방인지는 온 길이 아니라 방의 값이 정한다", () => {
  const open = new Stage(2, {}, true);
  // 판 머리가 오기 전에도 대기가 아니다.
  open.until(() => {
    assert.deepEqual(lobbies(open), [null, null]);
    return open.screens.every(({ path }) => path.play?.number === 1);
  });
  assert.ok(open.room.now <= 4);
  const closed = new Stage(2, { shared: { [ROOM_KEY]: writeRoom(SEED, true) } });
  closed.tick(30);
  assert.deepEqual([lobbies(closed), headersIn(closed)], [["host", "guest"], []]);
  // 모양이 틀린 값은 없는 것이다.
  closed.room.tell({ name: "shared", key: ROOM_KEY, value: 7 });
  closed.tick(30);
  assert.deepEqual([lobbies(closed), headersIn(closed)], [["host", "guest"], []]);
});

// 아무나 마구 들고 나고 끊기고 죽고 박자가 밀리는 600박자. startsAfter부터 방장이 아닌 사람과 끊긴 사람도 시작을 누른다.
function rush(seed: number) {
  const next = randomFrom(seed);
  const stage = new Stage(1 + next(4), { shared: {}, delay: 1 + next(4), firstTick: next(65536) }, true);
  const plays: Play[] = [];
  // 박자를 몰아 받는 창도 35걸음에 끝낸다.
  stage.arrange = (play) => {
    plays.push(play);
    const { firm } = play;
    const tick = firm.tick.bind(firm);
    firm.tick = (states, gone) => {
      tick(states, gone);
      if (firm.steps === 35) crownAi(play);
    };
  };
  const startsAfter = 20 + next(200);
  const seen = [...stage.screens];
  const offline = new Map<Screen, number>();
  const held = new Map<Screen, number>();
  // 받고 있는 창이 모두 판도 결과도 없이 잇따라 보낸 박자
  let stuck = 0;
  let longest = 0;
  for (let n = 0; n < 600; n++) {
    const one = stage.screens[next(stage.screens.length)]!;
    const [dice, told] = [next(1000), next(2) === 0];
    if (dice < 40 && stage.screens.length < 8) seen.push(stage.enter(`new-${seen.length}`));
    else if (stage.screens.length > 1 && !offline.has(one) && !held.has(one)) {
      if (dice < 55) stage.leave(one);
      else if (dice < 80) {
        stage.drop(one, told);
        offline.set(one, n + 2 + next(40));
      } else if (dice < 90) {
        stage.die(one, told);
        seen.push(stage.revisit(one.window.me));
      } else if (dice < 100) {
        stage.hold(one);
        held.set(one, n + 1 + next(15));
      }
    }
    for (const [screen, until] of offline) if (until <= n && offline.delete(screen)) stage.room.rejoin(screen.window);
    for (const [screen, until] of held) if (until <= n && held.delete(screen)) stage.wake(screen);
    if (n >= startsAfter) for (const { path } of stage.screens) if (next(20) === 0) path.start();
    stage.tick();
    if (n < startsAfter) assert.ok(stage.screens.every(({ window }) => !window.shared[HEADER_KEY]), `씨앗 ${seed}`);
    const here = stage.screens.filter((screen) => screen.window.shared[HEADER_KEY] && !offline.has(screen) && !held.has(screen));
    stuck = here.length > 0 && here.every(({ path }) => !path.play && !path.result) ? stuck + 1 : 0;
    longest = Math.max(longest, stuck);
  }
  return { seen, plays, longest };
}

test("마구 들고 나고 끊기고 죽는 비밀방에서 아무나 시작을 눌러도 첫 판은 갈리지 않고, 시작한 뒤에는 멈추지 않는다", () => {
  let stood = 0;
  warned(() => {
    for (let seed = 1; seed <= 8; seed++) {
      const { seen, plays, longest } = rush(seed);
      const first = plays.filter(({ number }) => number === 1);
      stood += first.length;
      agreed(first.map(({ opensAt, row }) => [opensAt & 65535, row.map(({ login }) => login)]));
      const sums = seen.flatMap(({ sums }) => (sums[1] ? [sums[1]] : [])).sort((a, b) => b.length - a.length);
      for (const each of sums) assert.deepEqual(each, sums[0]!.slice(0, each.length), `씨앗 ${seed}`);
      assert.ok(longest <= LONGEST_WAIT, `씨앗 ${seed}, ${longest}박자`);
      assert.ok(seen.some(({ rows }) => rows[3]), `씨앗 ${seed}`);
    }
  });
  assert.ok(stood > 16, `${stood}`);
});

// 앞이 막히거나 가끔 아무 때나 넓은 쪽으로 꺾고, 갈 곳이 없으면 넘는다.
function steer({ path }: Screen, random: (n: number) => number) {
  const { play } = path;
  if (!play || play.next || path.away || play.me.rank !== null) return;
  const { round, steps } = play.firm;
  const { me } = play;
  const room = (dir: Dir) => {
    let n = 0;
    for (let p = ahead(me, dir); round["cells"][(p.y + 1) * (GRID_CELLS + 2) + p.x + 1] === 0; p = ahead(p, dir)) n++;
    return n;
  };
  if (room(me.dir) > 4 && random(6) > 0) return;
  path.foresee(steps, () => {});
  const [one, other] = [1, 3].map((turn) => ((me.dir + turn) % 4) as Dir) as [Dir, Dir];
  const dir = room(one) > room(other) ? one : other;
  path.ask(room(dir) > 0 ? dir : "jump");
}
// 모두 꺾으며 count박자를 간다.
function drive(stage: Stage, count: number, random = randomFrom(7)) {
  for (let i = 0; i < count; i++) {
    stage.tick();
    for (const screen of stage.screens) steer(screen, random);
  }
}
// 사람 seats명이 달리는 첫 판의 count번째 박자까지
function running(seats: number, count: number, options?: ConstructorParameters<typeof FakeRoom>[1]) {
  const stage = new Stage(seats, options);
  stage.toRound(1);
  drive(stage, count);
  return stage;
}
// 지켜본 걸음이 0부터 빠짐없고, 걸음마다의 합과 길과 열에서 나간 사람이 뛰던 창의 것과 같다.
function follows(guest: Screen, runner: Screen, number = 1) {
  const { steps, sums, gone } = guest.watched[number]!;
  const lost = (each: number[]) => runner.rows[number]!.map(({ seat }) => seat).filter((seat) => each.includes(seat));
  assert.deepEqual(steps, steps.map((_, i) => i));
  assert.deepEqual(gone.slice(1).map(lost), runner.gone[number]!.slice(0, gone.length - 1).map(lost));
  assert.deepEqual(sums.slice(1), runner.sums[number]!.slice(0, sums.length - 1));
  const { paths } = runner.trails[number]!;
  assert.deepEqual(guest.trails[number]!.paths, runner.sums[number]!.length === steps.length - 1 ? paths : guest.trails[number]!.paths.map((path, id) => paths[id]!.slice(0, path.length)));
  return steps.length - 1;
}
const eventsIn = (stage: Stage) => stage.room.log.flatMap(({ told }, i) => told.flatMap((each) => {
  const event = each.name === "event" ? readEvent(each.value) : null;
  return each.name === "event" && event ? [{ event, sender: each.sender, at: i + 1 }] : [];
}));
const asksIn = (stage: Stage) => eventsIn(stage).flatMap(({ event, sender, at }) => (event.kind === "ask" ? [{ to: event.seat, from: sender, at }] : []));
const cutsIn = (stage: Stage) => eventsIn(stage).filter(({ event }) => event.kind === "part" && event.index === 0).length;

for (const [name, firstTick, crowned] of [["첫 판", 0, false], ["1등이 점수를 안고 왔고 박자 번호가 65535에서 0으로 넘어가는 판", 65536 - 130, true]] as const) {
  test(`아무 박자에서 자른 기록과 그 뒤의 박자로 만든 굳은 판이 처음부터 민 것과 걸음마다 합이 같다. ${name}`, () => {
    const stage = new Stage(4, { firstTick });
    if (crowned) {
      stage.arrange = crownSeat(1);
      stage.toEnd();
      stage.arrange = () => {};
    }
    const number = crowned ? 2 : 1;
    stage.toRound(number);
    const [{ path, window, sums }, , leaver, cut] = stage.screens as [Screen, Screen, Screen, Screen];
    const play = path.play!;
    const cuts: { record: RoundRecord; steps: number }[] = [];
    const ticks: { states: States; gone: number[] }[] = [];
    const random = randomFrom(3);
    for (let n = 1; n <= 80; n++) {
      if (n === 4 || n === 12) path.ask(((play.me.dir + 1) % 4) as Dir);
      // 나란한 꺾기를 억지로 싣는다.
      if (n === 20) {
        play.inputs.kept.push({ step: 3, move: ((play.me.dir + 2) % 4) as Dir });
        path["send"](play);
      }
      if (n === 45) stage.leave(leaver);
      if (n === 60) stage.drop(cut);
      // 끊긴 뒤에 나가도 한 번만 적는다.
      if (n === 70) stage.leave(cut);
      stage.tick();
      if (n > 32) for (const screen of stage.screens) steer(screen, random);
      ticks.push({ states: structuredClone(window.states), gone: [...play.gone] });
      const now = path["now"];
      cuts.push({ record: readRecord(writeRecord(play.record(now)), now)!, steps: play.firm.steps });
    }
    const seats = play.row.map(({ seat }) => seat);
    cuts.forEach(({ record, steps }, i) => {
      const firm = new FirmRound({ ...FIRST, number }, seats, SEED);
      const seen: number[] = [];
      firm.replay(record, () => seen.push(firm.round.checksum()));
      assert.deepEqual([firm.steps, seen.length], [steps, steps]);
      for (const { states, gone } of ticks.slice(i + 1)) {
        const before = firm.steps;
        firm.tick(states, [...goneBy(record, Infinity), ...gone]);
        if (firm.steps > before) seen.push(firm.round.checksum());
      }
      assert.deepEqual(seen, sums[number], `${i + 1}번째 박자`);
    });
    // 바라던 때가 모두 들었다.
    const last = cuts.at(-1)!.record;
    assert.deepEqual(last.gone.map(({ seat }) => seat), [2, 3]);
    assert.deepEqual(cuts[44]!.record.gone, last.gone.slice(0, 1));
    assert.equal(last.heir?.seat, crowned ? 1 : undefined);
    assert.deepEqual(last.row[0]!.eaten[0], { step: 3, move: (last.row[0]!.start + 2) % 4 });
    assert.ok(last.row.flatMap(({ eaten }) => eaten).length > 4 && cuts.slice(0, 20).every(({ steps }) => steps === 0));
    assert.notEqual(cuts[3]!.record.row[0]!.start, last.row[0]!.start);
    assert.equal(last.openedAt > 65535 - 130 && last.openedAt < 65536 && last.cutAt > 65535, crowned);
  });
}

test("도는 판에 온 창은 안내 뒤에 그 판을 받아 끝까지 같은 합과 길로 지켜보고, 결과를 보고 다음 판에 선다", () => {
  const { log } = console;
  const stage = running(3, 90);
  const guest = stage.enter("guest");
  const [runner] = stage.screens as [Screen];
  const lines: string[] = [];
  const receive = guest.window.receive.bind(guest.window);
  guest.window.receive = (bundle) => {
    console.log = (line: string) => lines.push(line);
    receive(bundle);
    console.log = log;
  };
  assert.deepEqual([guest.path.play, guest.path.watching], [null, null]);
  drive(stage, 5);
  // 청한 것이 두 박자, 기록이 두 박자 걸린다.
  assert.equal(guest.watched[1]!.from - stage.room.now, 0);
  assert.equal(guest.path.watching!.firm.steps, runner.path.play!.firm.steps);
  assert.equal(guest.path.play, null);
  const steps = runner.path.play!.firm.steps;
  while (!runner.path.play!.next) drive(stage, 1);
  assert.equal(follows(guest, runner), runner.sums[1]!.length);
  assert.ok(runner.sums[1]!.length > steps + 30);
  assert.deepEqual([guest.path.watching!.firm.round.ended, guest.path.result], [true, null]);
  stage.tick(2);
  assert.equal(guest.path.result!.number, 1);
  assert.ok(guest.path.watching);
  const checks = Math.floor(runner.sums[1]!.length / 30);
  const got = lines.filter((line) => line.startsWith("도는 판을 받음"));
  assert.match(got.join(), /^도는 판을 받음 0\.4초, 조각 \d, 다시 청함 0, 다시 계산 \d+ms$/);
  assert.deepEqual([lines.length, lines.filter((line) => line.startsWith("합")).length, lines.filter((line) => line.startsWith("끝")).length], [checks + 2, checks, 1]);
  stage.toRound(2);
  assert.equal(guest.path.watching, null);
  assert.equal(agreed(stage.screens.map(({ rows }) => rows[2]!.length)), 4);
  // 지켜보는 동안 상태 값을 쓰지 않는다.
  assert.ok(stage.room.log.slice(0, guest.opened[2]! - 1).every(({ states }) => !states.has(3)));
});

test("열에 들지 못했거나 출발 전에 온 창도 받고, 받은 뒤에 고른 쪽까지 같다", () => {
  for (let before = 0; before <= 18; before += 3) {
    const stage = new Stage(2);
    stage.toRound(1);
    stage.tick(before);
    const guest = stage.enter("guest");
    const [runner] = stage.screens as [Screen];
    for (let n = before; n < 40; n++) {
      if (n === 16) runner.path.ask(((runner.path.play!.me.dir + 1) % 4) as Dir);
      drive(stage, 1);
    }
    assert.ok(follows(guest, runner) >= 9, `${before}박자`);
  }
  // 둘째 판이 열리기 한 박자 앞에 온다.
  const stage = new Stage(2);
  stage.arrange = crownAi;
  stage.toEnd();
  stage.arrange = () => {};
  stage.tick(RESULT_TICKS - 1);
  const guest = stage.enter("guest");
  stage.tick();
  const [runner] = stage.screens as [Screen];
  assert.deepEqual([runner.path.play!.number, guest.path.play, guest.path.late], [2, null, true]);
  drive(stage, 40);
  assert.ok(follows(guest, runner, 2) >= 9);
});

for (const [name, come] of [
  ["남이 나간 자리 0에 앉음", (stage) => (stage.leave(stage.screens[0]!), stage.enter("guest"))],
  ["남이 나간 자리 1에 앉음", (stage) => (stage.leave(stage.screens[1]!), stage.enter("guest"))],
  ["온 뒤에 자리 0이 나감", (stage) => {
    const guest = stage.enter("guest");
    stage.leave(stage.screens[0]!);
    return guest;
  }],
  ["방이 아는 끊김 뒤에 이음", (stage) => {
    const cut = stage.screens[1]!;
    stage.drop(cut);
    stage.tick();
    warned(() => stage.room.rejoin(cut.window));
    return cut;
  }],
] as [string, (stage: Stage) => Screen][]) {
  test(`출발 전에 받아도 이미 나간 사람을 처음 따라갈 쪽으로 고르지 않는다: ${name}`, () => {
    for (let before = 0; before <= 12; before++) {
      const stage = new Stage(3);
      stage.toRound(1);
      stage.tick(before);
      const guest = come(stage);
      stage.until(() => guest.path.watching !== null);
      const { firm, gone } = guest.path.watching!;
      assert.deepEqual([firm.steps, gone.length], [0, 1]);
      const first = firm.round.runners[firstOf(firm.round, guest.window.me, gone)]!;
      stage.until(() => firm.steps === 1);
      assert.equal(first.rank, null, `${before}박자`);
    }
  });
}

test("다섯이 함께 와도 기록 하나를 같이 받고, 보내는 중에 온 청하기에는 다 보낸 뒤 한 번만 새로 자른다. 한도가 작아도 같다", () => {
  const together = running(3, 60);
  const five = [1, 2, 3, 4, 5].map((n) => together.enter(`guest-${n}`));
  drive(together, 30);
  assert.equal(cutsIn(together), 1);
  for (const guest of five) assert.ok(follows(guest, together.screens[0]!) > 30);

  const small = running(3, 120, { eventBytes: 9 });
  const guests: Screen[] = [];
  for (let i = 0; i < 4; i++) {
    guests.push(small.enter(`guest-${i}`));
    drive(small, i === 0 ? 4 : 1);
  }
  drive(small, 60);
  const parts = eventsIn(small).flatMap(({ event, at }) => (event.kind === "part" ? [{ ...event, at }] : []));
  assert.ok(parts[0]!.count > 10 && parts.every(({ bytes }) => bytes.length <= 4));
  assert.equal(cutsIn(small), 2);
  // 첫 기록이 끝난 뒤에 둘째가 간다.
  assert.deepEqual(parts.map(({ index }) => index), [...Array(parts[0]!.count).keys(), ...Array(parts.at(-1)!.count).keys()]);
  // 한꺼번에 열 개까지다.
  assert.equal(parts.filter(({ at }) => at === parts[0]!.at).length, 10);
  for (const guest of guests) assert.ok(follows(guest, small.screens[0]!) > 30);
});

test("답할 사람이 자른 바로 앞뒤에 한 사람이 나가거나 끊기고 새 사람이 들어와도 모두 같은 판을 지켜본다", () => {
  for (const delay of [1, 3]) {
    for (let after = 0; after <= 2 * delay + 1; after++) {
      const stage = running(3, 45, { delay });
      const [runner, second, third] = stage.screens as [Screen, Screen, Screen];
      const guests = [stage.enter("first")];
      drive(stage, after);
      stage.leave(third);
      guests.push(stage.enter("second"));
      drive(stage, 1);
      stage.drop(second);
      guests.push(stage.enter("third"));
      drive(stage, 30);
      for (const guest of guests) assert.ok(follows(guest, runner) > 30, `지연 ${delay}, ${after}박자 뒤`);
    }
  }
});

test("방장이 away 없이 빠르게 다시 붙으면 제게 청하지 않고 남에게서 받아, 제 캐릭터가 달리는 판을 지켜본다", () => {
  const stage = running(3, 40);
  const [host, runner] = stage.screens as [Screen, Screen];
  stage.drop(host, false);
  stage.tick(1);
  warned(() => stage.room.rejoin(host.window));
  assert.equal(host.window.host, 0);
  stage.tick();
  assert.deepEqual([host.path.play, host.path.watching], [null, null]);
  drive(stage, 30);
  assert.deepEqual(asksIn(stage).map(({ from, to }) => [from, to]), [[0, 1]]);
  assert.ok(follows(host, runner) > 25);
  assert.equal(host.path.ask(0), false);
  // 지켜보다 다시 끊겼다 붙어도 처음부터 다시 받는다.
  stage.drop(host, false);
  stage.tick(2);
  warned(() => stage.room.rejoin(host.window));
  assert.equal(host.path.watching, null);
  drive(stage, 10);
  assert.ok(follows(host, runner) > 30);
});

test("점수 없이 연승만 안고 온 1등의 판도 같은 합으로 받는다", () => {
  const stage = running(2, 45);
  const lines = Array.from({ length: RUNNERS }, (_, i) => ({ who: i < 2 ? i : RUNNERS + i - 2, rank: i + 1, score: 0, name: 0 }));
  forge(stage, writeHeader({ number: 2, opensAt: stage.room.now + 5, streak: 3, winner: shorten("player-0"), lines }));
  stage.toRound(2);
  assert.deepEqual(carriedIn(stage.screens[0]!.path.play!)[0], [0, 3]);
  const guest = stage.enter("guest");
  drive(stage, 40);
  assert.ok(follows(guest, stage.screens[0]!, 2) > 10);
});

test("지켜보던 사람이 나간 뒤에 온 사람도 그 판을 받는다", () => {
  const stage = running(2, 45);
  const first = stage.enter("first");
  drive(stage, 8);
  assert.ok(first.path.watching);
  stage.leave(first);
  drive(stage, 2);
  const second = stage.enter("second");
  drive(stage, 20);
  assert.ok(follows(second, stage.screens[0]!) > 30);
});

test("받기 전에 끊겼다 다시 붙으면 모은 것과 청하기를 버리고 바로 다시 청한다. 그 사이 한 사람이 나가도 같은 판을 받는다", () => {
  // 지연, 온 뒤와 끊긴 뒤와 한 사람이 나간 뒤의 박자. 마지막은 끊긴 동안 잘린 기록이 다시 청한 뒤에 닿는다.
  for (const [delay, before, cut, left] of [[2, 1, 1, 2], [2, 2, 1, 2], [2, 3, 1, 2], [2, 4, 1, 2], [3, 1, 3, 1]] as const) {
    const stage = running(3, 45, { delay });
    const [runner, , third] = stage.screens as [Screen, Screen, Screen];
    const guest = stage.enter("guest");
    drive(stage, before);
    stage.drop(guest, false);
    drive(stage, cut);
    stage.leave(third);
    drive(stage, left);
    warned(() => stage.room.rejoin(guest.window));
    const back = stage.room.now;
    drive(stage, 30);
    assert.equal(asksIn(stage).at(-1)!.at, back + 1 + delay);
    assert.equal(guest.watched[1]!.from, back + 1 + 2 * delay);
    assert.ok(follows(guest, runner) > 30, `지연 ${delay}, ${before}박자`);
  }
});

// 답할 사람의 조각을 모두 바꾼다. 없애려면 빈 것을 돌려준다.
function tamper({ window }: Screen, change: (part: Uint8Array) => Uint8Array[]) {
  const send = window.send.bind(window);
  window.send = (value) => {
    if (readEvent(value)?.kind !== "part") return send(value);
    for (const each of change(value)) send(each);
    return { sent: true };
  };
}

test("청한 사람이 나가거나 말없이 끊기거나 판을 내놓거나 틀린 기록을 보내면 20박자 뒤 다음 사람에게서 받는다", () => {
  const ways: Record<string, (stage: Stage, host: Screen) => void> = {
    나감: (stage, host) => stage.leave(host),
    끊김: (stage, host) => stage.drop(host, false),
    내놓음: (stage, host) => {
      stage.drop(host, false);
      warned(() => stage.room.rejoin(host.window));
    },
    "조각을 보내다 멈춤": (_, host) => tamper(host, (part) => (part[2] === 0 ? [part] : [])),
    "틀린 기록": (_, host) => tamper(host, (part) => [Uint8Array.of(...part, 0)]),
  };
  for (const [name, act] of Object.entries(ways)) {
    const stage = running(4, 45, { eventBytes: 30 });
    const [host, runner] = stage.screens as [Screen, Screen];
    const guest = stage.enter("guest");
    const came = stage.room.now;
    stage.tick();
    act(stage, host);
    drive(stage, 45);
    assert.deepEqual(asksIn(stage).filter(({ from }) => from === guest.window.me).map(({ to }) => to), [0, 1], name);
    const took = guest.watched[1]!.from - came;
    assert.ok(took >= 25 && took <= 29, `${name} ${took}`);
    assert.ok(follows(guest, runner) > 30, name);
  }
});

test("아무도 답하지 않으면 방장부터 자리 차례로 돌며 다시 청하고, 안내로 남아 다음 판에 선다", () => {
  const stage = new Stage(4);
  // 1번이 방장을 이은 뒤 방장보다 작은 자리에 새 사람이 앉아 둘째 판을 함께 뛴다.
  stage.arrange = crownAi;
  stage.toEnd();
  stage.arrange = () => {};
  stage.leave(stage.screens[0]!);
  stage.enter("new");
  stage.toRound(2);
  drive(stage, 30);
  // 판을 내놓은 3번에게는 청하지 않는다.
  const released = stage.screens.find(({ window }) => window.me === 3)!;
  stage.drop(released);
  stage.tick(2);
  for (const screen of stage.screens) tamper(screen, () => []);
  warned(() => stage.room.rejoin(released.window));
  stage.tick(3);
  const guest = stage.enter("guest");
  assert.deepEqual([guest.window.me, guest.window.host], [4, 1]);
  stage.tick(85);
  const asks = asksIn(stage).filter(({ from }) => from === 4);
  assert.deepEqual(asks.map(({ to }) => to), [1, 0, 2, 1, 0]);
  assert.deepEqual(asks.slice(1).map(({ at }, i) => at - asks[i]!.at), [20, 20, 20, 20]);
  assert.deepEqual([guest.path.play, guest.path.watching, guest.path.result], [null, null, null]);
  stage.toRound(3);
  assert.deepEqual(guest.watched, {});
});

test("모르는 종류, 다른 판의 것, 다른 사람의 것, 차례가 틀린 것, 모양이 틀린 기록은 없는 것으로 친다", () => {
  const stage = running(3, 60);
  const [host, runner] = stage.screens as [Screen, Screen];
  tamper(host, () => []);
  const guest = stage.enter("guest");
  drive(stage, 2);
  assert.deepEqual(asksIn(stage), []);
  const roundByte = roundByteOf(1);
  // 지금 자른 기록을 셋으로 나눈 조각
  const parts = (change = (bytes: Uint8Array) => bytes) => {
    const bytes = change(writeRecord(host.path.play!.record(host.path["now"])));
    return writeParts(roundByte, bytes, Math.ceil(bytes.length / 3) + 5);
  };
  const tell = (value: Uint8Array | string, sender = 0) => stage.room.tell({ name: "event", value: value as Uint8Array, sender });
  const each = (change: (part: Uint8Array) => Uint8Array | string, sender?: number) => () => parts().forEach((part) => tell(change(part), sender));
  const put = (at: number, value: number) => (bytes: Uint8Array) => bytes.map((byte, i) => (i === at ? value : byte));
  const wrong: Record<string, () => void> = {
    "모르는 종류": each(put(0, 9)),
    "다른 판": each(put(1, roundByte + 1)),
    "다른 사람": each((part) => part, 1),
    "바이트가 아님": each(String),
    "조각의 수가 0": each(put(3, 0)),
    "처음이 없음": () => parts().slice(1).forEach((part) => tell(part)),
    "가운데가 없음": () => parts().filter((_, i) => i !== 1).forEach((part) => tell(part)),
    "뒤섞임": () => parts().reverse().forEach((part) => tell(part)),
    "끝나기 전에 처음부터 다시": () => [...parts().slice(0, 2), ...parts().slice(0, 2)].forEach((part) => tell(part)),
    "열이 빔": () => parts((bytes) => put(4, 0)(put(5, 0)(bytes))).forEach((part) => tell(part)),
    "자른 박자가 앞날": () => parts((bytes) => put(3, bytes[3]! + 9)(bytes)).forEach((part) => tell(part)),
    "한 바이트 남음": () => parts((bytes) => Uint8Array.of(...bytes, 0)).forEach((part) => tell(part)),
  };
  for (const [name, act] of Object.entries(wrong)) {
    act();
    // 버린 기록을 들고 있다가 그 앞날이 되었을 때 받지 않는지도 본다.
    stage.tick(name === "자른 박자가 앞날" ? 12 : 1);
    assert.equal(guest.path.watching, null, name);
  }
  // 겹친 조각은 버리고 이어 모은다.
  for (const part of parts()) [part, part].forEach((twice) => tell(twice));
  tell(parts()[2]!);
  stage.tick();
  assert.ok(guest.path.watching);
  drive(stage, 20);
  assert.ok(follows(guest, runner) > 30);
  // 내 자리에 온 것이 아니거나 다른 판의 청하기에는 답하지 않는다.
  const before = cutsIn(stage);
  for (const ask of [writeAsk(roundByte, 5), writeAsk(roundByte + 1, 1), writeAsk(roundByte, 3)]) tell(ask, 3);
  stage.tick(5);
  assert.equal(cutsIn(stage), before);
  tell(writeAsk(roundByte, 1), 3);
  stage.tick(4);
  assert.equal(cutsIn(stage), before + 1);
});

test("다음 사람에게 다시 청하면 앞사람에게서 모은 조각에 이어 붙이지 않는다", () => {
  const stage = running(2, 60);
  const [host] = stage.screens as [Screen];
  for (const screen of stage.screens) tamper(screen, () => []);
  const guest = stage.enter("guest");
  stage.tick(3);
  const [first, ...rest] = writeParts(roundByteOf(1), writeRecord(host.path.play!.record(host.path["now"])), 30) as [Uint8Array, ...Uint8Array[]];
  stage.room.tell({ name: "event", value: first, sender: 0 });
  stage.until(() => asksIn(stage).length === 2);
  for (const value of rest) stage.room.tell({ name: "event", value, sender: 1 });
  stage.tick();
  assert.equal(guest.path.watching, null);
  for (const value of [first, ...rest]) stage.room.tell({ name: "event", value, sender: 1 });
  stage.tick();
  assert.ok(guest.path.watching);
});

test("모으기 앞에서 잘린 기록은 버리고 다음 기록을 기다린다. 모으기 시작한 박자까지 담긴 것은 받는다", () => {
  for (const early of [0, 1]) {
    const stage = running(2, 45);
    const [host] = stage.screens as [Screen];
    tamper(host, () => []);
    const bytes: Uint8Array[] = [];
    const cut = () => bytes.push(writeRecord(host.path.play!.record(host.path["now"])));
    cut();
    const guest = stage.enter("guest");
    stage.tick();
    cut();
    stage.tick(2);
    for (const value of writeParts(roundByteOf(1), bytes[1 - early]!, 128)) stage.room.tell({ name: "event", value, sender: 0 });
    stage.tick();
    assert.equal(guest.path.watching !== null, early === 0);
  }
});

// 조각의 한 비트를 바꾼다.
const flip = (at: number) => (part: Uint8Array) => [part.map((byte, i) => (i === at ? byte ^ 0x40 : byte))];

test("합이 다른 판은 받은 박자나 지켜보던 중에 버리고 까닭을 남긴다. 그 판은 다시 청하지 않고 다음 판에 선다", () => {
  // 자리 0이 출발한 쪽을 바꾼다. 판의 조각에서 기록은 4바이트 뒤, 출발한 쪽은 그 13바이트 뒤다.
  const lied = running(2, 100);
  tamper(lied.screens[0]!, flip(17));
  const fooled = lied.enter("guest");
  const broken = running(2, 60);
  const watcher = broken.enter("guest");
  drive(broken, 6);
  watcher.path.watching!.firm.round.runners[9]!.crashes++;
  for (const [stage, guest] of [[lied, fooled], [broken, watcher]] as const) {
    const lines = warned(() => {
      drive(stage, stage === lied ? 5 : 60);
      assert.equal(guest.path.watching, null);
      // 버린 판의 걸음은 알리지 않는다. 지켜보던 창에는 걸음 30의 합이 한두 박자 뒤에 닿는다.
      assert.equal(guest.watched[1]!.steps.at(-1), stage === lied ? 29 : 30);
      // 끊겼다 붙어도 그 판은 청하지 않는다.
      stage.drop(guest);
      stage.tick(3);
      stage.room.rejoin(guest.window);
      drive(stage, 45);
    });
    assert.deepEqual(lines.map((line) => line.replace(/\d+/g, "N")), ["지켜보던 판을 버린다: 걸음 N의 합이 자리 N의 것과 다르다", "판을 내놓는다: 다시 붙었다"]);
    assert.equal(asksIn(stage).length, 1);
    assert.deepEqual([guest.path.play, guest.path.watching], [null, null]);
    stage.toRound(2);
  }
  // 합이 달라 제 판을 내놓은 사람도 그 판을 청하지 않는다.
  const own = running(3, 40);
  own.screens[2]!.path.play!.firm.round.runners[0]!.crashes++;
  assert.equal(warned(() => drive(own, 90)).length, 1);
  assert.deepEqual([own.screens[2]!.path.play, own.screens[2]!.path.watching, asksIn(own)], [null, null, []]);
});

test("받기 전에 판이 끝나거나 새 판 머리가 닿으면 모은 것을 버리고, 결과를 보고 다음 판에 선다", () => {
  const probe = new Stage(2);
  probe.toEnd();
  const ends = probe.room.now;
  for (const before of [6, 5, 4, 3, 1, -1]) {
    const stage = new Stage(2);
    stage.tick(ends - before);
    const guest = stage.enter("guest");
    const [runner] = stage.screens as [Screen];
    stage.tick(before + 3);
    assert.equal(runner.sums[1]!.length, probe.screens[0]!.sums[1]!.length);
    assert.deepEqual(guest.path.result!.lines.map(({ mine, ...line }) => line), runner.path.result!.lines.map(({ mine, ...line }) => line));
    if (guest.watched[1]) follows(guest, runner);
    else assert.ok(before < 5);
    stage.toRound(2);
    assert.equal(agreed(stage.screens.map(({ rows }) => rows[2]!.length)), 3);
  }
  // 도는 중에 새 판 머리가 닿으면 지켜보던 판도 버린다.
  const stage = running(2, 45);
  const watching = stage.enter("watching");
  drive(stage, 6);
  const late = stage.enter("asking");
  assert.ok(watching.path.watching);
  stage.tick(2);
  assert.ok(late.path["kept"].length > 0 && late.path["request"]);
  forge(stage, writeHeader({ ...FIRST, number: 2, opensAt: stage.room.now + 10 }));
  stage.tick();
  assert.equal(watching.path.watching, null);
  assert.deepEqual([late.path["kept"], late.path["request"]], [[], null]);
  stage.tick(5);
  assert.deepEqual([late.path.watching, late.watched], [null, {}]);
  stage.toRound(2);
  assert.equal(agreed(stage.screens.map(({ rows }) => rows[2]!.length)), 4);
});

test("뛰던 사람이 모두 나가면 지켜보던 사람이 새 판을 열고, 지켜보던 판을 버리고 선다", () => {
  const stage = running(2, 45);
  const runners = [...stage.screens];
  const guest = stage.enter("guest");
  drive(stage, 8);
  assert.ok(guest.path.watching);
  for (const runner of runners) stage.leave(runner);
  // 답할 사람이 없으면 청하지 않는다.
  stage.enter("late");
  const left = stage.room.now;
  stage.toRound(2);
  assert.ok(stage.room.now - left >= 10 && stage.room.now - left <= 12);
  assert.equal(guest.path.watching, null);
  assert.equal(asksIn(stage).length, 1);
});

test("방이 닫히면 지켜보던 판도 거둔다", () => {
  const stage = running(1, 45);
  const guest = stage.enter("guest");
  drive(stage, 8);
  assert.ok(guest.path.watching);
  warned(() => guest.window.close("idle"));
  assert.equal(guest.path.watching, null);
});

for (const [name, cameBack, come] of [
  ["빈자리에 온 창", false, (stage: Stage) => stage.enter("guest")],
  ["달리던 사람이 나간 자리에 앉은 창", false, (stage: Stage) => {
    stage.leave(stage.screens[1]!);
    return stage.enter("guest");
  }],
  ["망을 끊었다 이은 창", true, (stage: Stage) => {
    const screen = stage.screens[1]!;
    screen.window.drop();
    stage.tick(3);
    stage.room.rejoin(screen.window);
    return screen;
  }],
  ["나감 없이 죽은 페이지의 자리에 새로 연 창", true, (stage: Stage) => {
    stage.die(stage.screens[1]!, false);
    stage.tick(3);
    return stage.revisit(1);
  }],
] as const) {
  test(`받은 판에는 열에 내 자리가 있어도 내 캐릭터가 없고, 그리는 동안에도 상태 값을 쓰지 않고 앞섬이 처음 값 그대로다: ${name}`, () => {
    const stage = running(3, 60);
    const guest = come(stage);
    stage.until(() => guest.path.watching !== null);
    const { path, window: { me } } = guest;
    const watching = path.watching!;
    const mine = watching.firm.round.runners.find((r) => r.seat === me);
    assert.deepEqual([path.seen === watching, path.play, watching.me, path.cameBack], [true, null, null, cameBack]);
    assert.deepEqual([mine !== undefined, mine?.rank === null], [me !== 3, cameBack]);
    // 끊긴 동안 쓴 값은 다시 붙은 뒤에 나간다.
    stage.tick(3);
    const from = stage.room.log.length;
    while (!watching.firm.round.ended) {
      stage.tick();
      path.look(performance.now() + 1000, 0.1, false);
      path.foresee(watching.firm.steps + 1, () => {});
      assert.equal(path.ask(((watching.firm.steps % 4) as Dir)), false);
      for (const screen of stage.screens) if (screen !== guest) steer(screen, () => 1);
    }
    assert.ok(stage.room.log.length - from > 50);
    assert.ok(stage.room.log.slice(from).every(({ states }) => !states.has(me)));
    assert.equal(path["clock"].leadMs, LEAD_MARGIN_MS);
    // 돌아온 사람의 캐릭터가 먹은 것을 내 입력으로 세지 않는다.
    assert.equal((watching.firm.taken[me]?.eaten.length ?? 0) > 0, me !== 3);
    assert.deepEqual([watching.tally.pressed, watching.tally.onTime, watching.tally.frames, watching.inputs.first], [0, 0, 0, 0]);
    stage.toRound(2);
    assert.ok(path.play!.me.seat === me && path.seen === path.play);
  });
}

test("지켜보는 창의 앞선 판에도 남이 실어 보낸 꺾기가 그 걸음에 들어 있다", () => {
  const stage = running(2, 60, { delay: 1 });
  const guest = stage.enter("guest");
  stage.until(() => guest.path.watching !== null);
  const [runner] = stage.screens as [Screen];
  const { play } = runner.path;
  const { watching } = guest.path;
  // 다섯 걸음 앞에서 먹을 꺾기를 싣는다.
  const dir = ((play!.me.dir + 1) % 4) as Dir;
  const step = play!.firm.steps + 5;
  play!.inputs.kept.push({ step, move: dir });
  runner.path["send"](play!);
  stage.tick(2);
  guest.path.foresee(step, () => {});
  assert.equal(watching!.ahead.runners[play!.me.id]!.dir, dir);
  assert.notEqual(watching!.firm.round.runners[play!.me.id]!.dir, dir);
  // 박자가 닿을 때마다 앞선 판을 다시 만들게 한다.
  assert.equal(watching!.stale, false);
  stage.tick();
  assert.equal(watching!.stale, true);
});

test("새 사람이 두 박자마다 끊임없이 와도 모두 받는다", () => {
  const stage = running(2, 60);
  const guests: Screen[] = [];
  for (let i = 0; i < 8; i++) {
    guests.push(stage.enter(`guest-${i}`));
    drive(stage, 2);
  }
  drive(stage, 30);
  for (const guest of guests) assert.ok(follows(guest, stage.screens[0]!) > 30);
});

test("보낼 조각이 남아 있어도 판이 끝나면 판 머리를 먼저 쓰고 남은 조각을 버린다. 판 머리의 내용은 그대로고 많아야 한 박자 늦다", () => {
  const run = (asks: boolean) => {
    const stage = running(1, 1, { eventBytes: 9 });
    const [runner] = stage.screens as [Screen];
    while (!runner.path.play!.next) {
      if (asks) stage.room.tell({ name: "event", value: writeAsk(roundByteOf(1), 0), sender: 1 });
      drive(stage, 1);
    }
    const end = stage.room.now;
    assert.equal(runner.path.play!.unsent.length > 0, asks);
    warned(() => stage.tick(4));
    const wrote = stage.room.log.findIndex(({ told }, i) => i >= end && told.some(({ name }) => name === "shared")) + 1;
    // 끝나기 전에 보낸 것만 두 박자 뒤까지 닿는다.
    assert.ok(eventsIn(stage).every(({ event, at }) => event.kind === "ask" || at < end + 2));
    return { end, wrote, ended: runner.ended[1], sums: runner.sums[1] };
  };
  const [quiet, busy] = [run(false), run(true)];
  assert.ok(busy.wrote - quiet.wrote <= 1 && quiet.wrote === quiet.end + 1);
  assert.deepEqual({ ...busy, wrote: 0 }, { ...quiet, wrote: 0 });
});

test("어떤 기록도 예외를 내거나 끝없이 돌지 않는다", () => {
  const stage = running(4, 90);
  const { path } = stage.screens[0]!;
  const now = path["now"];
  const bytes = writeRecord(path.play!.record(now));
  const random = randomFrom(5);
  let read = 0;
  const wrongs = Array.from({ length: 150 }, (_, i) => {
    if (i % 3 === 0) return Uint8Array.from({ length: random(80) }, () => random(256));
    const changed = bytes.slice();
    for (let n = 0; n < i % 3; n++) changed[random(changed.length)] = random(256);
    return changed;
  });
  // 가장 오래된 r0이면 판의 끝까지 민다.
  const oldest = bytes.slice();
  new DataView(oldest.buffer).setUint16(0, now - 32768);
  for (const each of [...wrongs, oldest]) {
    const record = readRecord(each, now);
    if (!record) continue;
    read++;
    const firm = new FirmRound(FIRST, record.row.map(({ seat }) => seat), SEED);
    firm.replay(record, () => {});
    assert.ok(firm.steps <= 2637);
    if (each === oldest) assert.ok(firm.round.ended);
  }
  assert.ok(read > 30, `${read}`);
});

// 마구 들고 나고 끊기고 죽는 방. asks가 거짓이면 아무도 기록을 청하지 않는다.
function tangle(seed: number, count: number, asks: boolean) {
  const next = randomFrom(seed);
  const turn = randomFrom(seed + 1000);
  const stage = new Stage(2, { delay: 1 + next(3) });
  const seen = [...stage.screens];
  const add = (screen: Screen) => {
    seen.push(screen);
    if (!asks) screen.window.send = () => ({ sent: true });
  };
  if (!asks) for (const { window } of stage.screens) window.send = () => ({ sent: true });
  const offline = new Map<Screen, number>();
  // 보이는 답할 사람이 모두 뛰고 있는데도 판 없이 잇따라 기다린 박자
  const waits = new Map<Screen, number>();
  let longest = 0;
  const answers = (seat: number, number: number) => stage.screens.some((screen) => screen.window.me === seat && !offline.has(screen) && screen.path.play?.number === number);
  for (let n = 0; n < count; n++) {
    const [dice, told, wait] = [next(1000), next(2) === 0, 2 + next(60)];
    const one = stage.screens[next(stage.screens.length)]!;
    if (dice < 25 && stage.screens.length < 8) add(stage.enter(`new-${seen.length}`));
    else if (stage.screens.length > 1 && !offline.has(one)) {
      if (dice < 33) stage.leave(one);
      else if (dice < 41) {
        stage.drop(one, told);
        offline.set(one, n + wait);
      } else if (dice < 44) {
        stage.die(one, told);
        add(stage.revisit(one.window.me));
      }
    }
    for (const [screen, until] of offline) {
      if (until > n) continue;
      offline.delete(screen);
      stage.room.rejoin(screen.window);
    }
    drive(stage, 1, turn);
    for (const screen of stage.screens) {
      const { path } = screen;
      const seats = path.late && !path.watching && !offline.has(screen) ? path["holders"]().map(({ seat }) => seat).filter((seat) => seat !== screen.window.me) : [];
      const waiting = seats.length > 0 && seats.every((seat) => answers(seat, path["header"]!.number));
      waits.set(screen, waiting ? (waits.get(screen) ?? 0) + 1 : 0);
      longest = Math.max(longest, waits.get(screen)!);
    }
  }
  return { stage, seen, longest };
}

test("마구 들고 나고 끊기고 죽는 방에서도 지켜보는 창의 합이 뛰는 창과 걸음마다 같고, 뛰는 창과 판 머리는 아무도 청하지 않을 때와 같다", () => {
  let compared = 0;
  const lines = warned(() => {
    for (let seed = 1; seed <= 3; seed++) {
      const [{ stage, seen, longest }, plain] = [true, false].map((asks) => tangle(seed, 450, asks)) as [ReturnType<typeof tangle>, ReturnType<typeof tangle>];
      // 같은 번호의 판이 버려지고 다시 열리지는 않으므로 번호로 찾는다.
      const truth = new Map<string, number>();
      for (const { sums } of seen) for (const [number, each] of Object.entries(sums)) each.forEach((sum, i) => truth.set(`${number} ${i + 1}`, sum));
      for (const { watched } of seen) {
        for (const [number, { steps, sums }] of Object.entries(watched)) {
          assert.deepEqual(steps, steps.map((_, i) => i));
          sums.forEach((sum, step) => {
            const own = truth.get(`${number} ${step}`);
            if (own === undefined) return;
            compared++;
            assert.equal(sum, own, `씨앗 ${seed}의 ${number}판 걸음 ${step}`);
          });
        }
      }
      // 받을 만큼 머문 창은 모두 받았다. 앞서 말없이 끊긴 사람에게 청했으면 20박자를 더 기다린다.
      assert.ok(longest <= ASK_AGAIN_TICKS + 2 * stage.room.delay + 2, `씨앗 ${seed}, ${longest}박자`);
      const headers = ({ room }: Stage) => room.log.flatMap(({ told }, i) => told.flatMap((each) => (each.name === "shared" ? [`${i} ${each.value}`] : [])));
      assert.deepEqual(headers(stage), headers(plain.stage));
      assert.deepEqual(seen.map(({ sums, ended }) => ({ sums, ended })), plain.seen.map(({ sums, ended }) => ({ sums, ended })));
      assert.ok(plain.seen.every(({ watched }) => Object.keys(watched).length === 0));
    }
  });
  assert.ok(compared > 1000, `${compared}`);
  assert.ok(lines.every((line) => !line.includes("다르다")));
});

const PRIVATE = { shared: { [ROOM_KEY]: writeRoom(SEED, true) } };
// 방장이 AI 없이 시작해 첫 판이 열린 비밀방
function friends(seats: number, options?: ConstructorParameters<typeof FakeRoom>[1]) {
  const stage = lobby(seats, { ...PRIVATE, ...options });
  stage.screens[0]!.path.start(true);
  stage.toRound(1);
  return stage;
}
const seatsOf = ({ firm }: Play) => firm.round.runners.map(({ seat }) => seat);

test("AI 없는 판은 둘이든 열이든 사람만 서고, 모든 창의 합과 판 머리와 결과가 같다", () => {
  for (let seats = 2; seats <= RUNNERS; seats++) {
    const stage = friends(seats);
    const all = Array.from({ length: seats }, (_, seat) => seat);
    for (const { path } of stage.screens) assert.deepEqual(seatsOf(path.play!), all);
    // 생김새는 AI를 넣은 방에서와 같이 자리의 것이다.
    const mixed = lobby(seats, PRIVATE);
    mixed.screens[0]!.path.start();
    mixed.toRound(1);
    const looks = (screen: Screen) => screen.path.play!.firm.round.runners.slice(0, seats).map(({ look }) => look);
    assert.deepEqual(looks(stage.screens[0]!), looks(mixed.screens[0]!));
    const random = randomFrom(seats);
    stage.until(() => {
      for (const screen of stage.screens) steer(screen, random);
      return stage.screens.every(({ ended }) => ended[1]);
    });
    const { ended } = agreed(stage.screens.map(({ opened, rows, sums, ended }) => ({ opened, rows, sums, ended })));
    assert.ok(stage.screens[0]!.sums[1]!.length > 10);
    stage.tick(3);
    assert.equal(ended[1], String(stage.screens[0]!.window.shared[HEADER_KEY]));
    const { lines } = readHeader(stage.screens[0]!.window.shared[HEADER_KEY], stage.room.tick)!;
    assert.deepEqual(lines.map(({ who }) => who).sort((a, b) => a - b), all);
    for (const { path } of stage.screens) assert.deepEqual(path.result!.lines.map(({ name }) => name).sort(), all.map((seat) => `player-${seat}`).sort());
  }
});

test("AI 없이는 붙어 있는 사람이 둘이 되어야 방장이 열고, AI를 넣으면 혼자여도 연다", () => {
  const stage = lobby(1, PRIVATE);
  const [host] = stage.screens as [Screen];
  const refused = () => {
    for (const { path } of stage.screens) path.start(true);
    stage.tick(20);
    assert.deepEqual(headersIn(stage), []);
  };
  refused();
  const friend = stage.enter("friend");
  stage.tick(5);
  stage.drop(friend);
  stage.tick();
  assert.deepEqual([host.window.players.length, host.path.accompanied], [2, false]);
  refused();
  warned(() => stage.room.rejoin(friend.window));
  stage.tick(5);
  friend.path.start(true);
  stage.tick(20);
  assert.deepEqual(headersIn(stage), []);
  const cut = lobby(2, PRIVATE);
  // 끊긴 사람이 나면, 붙어 있는 친구는 그대로 있다.
  cut.drop(cut.screens[0]!);
  assert.equal(cut.screens[0]!.path.accompanied, true);
  host.path.start(true);
  stage.toRound(1);
  assert.deepEqual(agreed(stage.screens.map(({ path }) => seatsOf(path.play!))), [0, 1]);

  const alone = lobby(1, PRIVATE);
  alone.screens[0]!.path.start();
  alone.toRound(1);
  assert.equal(seatsOf(alone.screens[0]!.path.play!).length, RUNNERS);
});

test("AI 없이 시작한 것은 다음 판, 도는 판에 온 사람, 끊겼다 돌아온 사람, 방장이 나간 뒤에도 그대로다", () => {
  const stage = friends(3);
  const [host, second, third] = stage.screens as [Screen, Screen, Screen];
  stage.arrange = (play) => crownSeat(play.row[0]!.seat)(play);
  stage.tick(3);
  const late = stage.enter("late");
  stage.drop(third);
  stage.tick(3);
  warned(() => stage.room.rejoin(third.window));
  stage.until(() => [late, third].every(({ path }) => path.watching));
  for (const guest of [late, third]) {
    assert.deepEqual(seatsOf(guest.path.watching!), [0, 1, 2]);
    follows(guest, host);
  }
  stage.leave(host);
  for (const number of [2, 3]) {
    stage.toRound(number);
    assert.deepEqual(agreed([second, third, late].map(({ path }) => seatsOf(path.play!))), [1, 2, 3]);
  }
  const [first, ...others] = agreed(stage.screens.map(({ path }) => carriedIn(path.play!)));
  assert.ok(first![1]! >= 1 && others.flat().every((each) => each === 0));
  // 판을 연 사람이 모두 바뀌어도 같다.
  for (const screen of [second, third]) stage.leave(screen);
  const heir = stage.enter("heir");
  stage.tick(5);
  assert.deepEqual(stage.screens.map(({ path }) => path.lobby), [null, null]);
  stage.toRound(4);
  assert.deepEqual(agreed([late, heir].map(({ path }) => seatsOf(path.play!))), [0, 3]);
});

test("혼자 남으면 결과를 보인 바로 뒤에 대기로 돌아가고, 온 친구도 대기를 보다 방장이 시작하면 새로 고른 대로 함께 뛴다", () => {
  for (const friendsOnly of [true, false]) {
    const stage = friends(2);
    const [host, gone] = stage.screens as [Screen, Screen];
    stage.tick(30);
    stage.leave(gone);
    stage.toEnd();
    assert.equal(host.path.result!.lines[0]!.name, "player-0");
    const ends = stage.room.now;
    while (host.path.result) {
      assert.deepEqual([host.path.lobby, host.path.late], [null, false]);
      stage.tick();
    }
    // 결과와 대기 사이에 다른 것이 없다.
    assert.deepEqual([stage.room.now - ends, host.path.lobby, host.path.seen], [RESULT_TICKS, "host", null]);
    host.path.start(true);
    stage.tick(200);
    const friend = stage.enter("friend");
    const before = headersIn(stage).length;
    for (let i = 0; i < 15; i++) {
      assert.equal(friend.path.late, false);
      stage.tick();
    }
    assert.deepEqual([lobbies(stage), headersIn(stage).length], [["host", "guest"], before]);
    host.path.start(friendsOnly);
    stage.until(() => stage.screens.every(({ path }) => path.play));
    // 앞의 판이 1이고, 열리지 못한 판이 2다.
    assert.deepEqual(agreed(stage.screens.map(({ path }) => [path.play!.number, seatsOf(path.play!).length])), [3, friendsOnly ? 2 : RUNNERS]);
    assert.ok(carriedIn(host.path.play!).flat().every((each) => each === 0));
  }
});

test("결과가 보이는 동안 다음 판이 열리는지 대기로 가는지를 맞게 가르고, 친구가 오고 나가고 끊기고 돌아오면 바로 바뀐다", () => {
  for (const stays of [true, false]) {
    const stage = friends(2);
    const [host, friend] = stage.screens as [Screen, Screen];
    const told = () => {
      stage.tick(5);
      assert.ok(host.path.result);
      return host.path.returnsToLobby;
    };
    stage.arrange = crownSeat(0);
    stage.toRound(2);
    stage.toEnd();
    assert.equal(told(), false);
    stage.drop(friend);
    assert.equal(told(), true);
    warned(() => stage.room.rejoin(friend.window));
    assert.equal(told(), false);
    stage.leave(friend);
    assert.equal(told(), true);
    const late = stage.enter("late");
    assert.deepEqual([told(), late.path.result !== null, late.path.returnsToLobby], [false, true, false]);
    if (!stays) stage.leave(late);
    assert.equal(told(), !stays);
    stage.until(() => !host.path.result);
    assert.deepEqual([host.path.lobby, host.path.play?.number], stays ? [null, 3] : ["host", undefined]);
  }
});

test("공개 방과 AI를 넣은 비밀방은 혼자여도 결과 뒤에 대기로 간다고 하지 않는다", () => {
  const mixed = lobby(1, PRIVATE);
  mixed.screens[0]!.path.start();
  for (const stage of [new Stage(1), mixed]) {
    stage.arrange = crownSeat(0);
    stage.toRound(1);
    stage.toEnd();
    const [{ path }] = stage.screens as [Screen];
    while (path.result) {
      assert.equal(path.returnsToLobby, false);
      stage.tick();
    }
    assert.equal(path.play!.number, 2);
  }
});

test("시작을 누른 바로 그때 친구가 나가면 대기로 돌아오고, 그 판 번호는 건너뛴다", () => {
  const stage = lobby(2, PRIVATE);
  const [host, friend] = stage.screens as [Screen, Screen];
  host.path.start(true);
  stage.leave(friend);
  stage.tick(3);
  assert.deepEqual([headersIn(stage).length, host.path.lobby, host.path.play], [1, "host", null]);
  stage.enter("next");
  stage.tick(15);
  host.path.start(true);
  stage.toRound(2);
});

test("AI 없는 비밀방은 판을 가진 사람이 없으면 스스로 다음 판을 열지 않고 모두 대기로 간다", () => {
  for (const told of [true, false]) {
    const stage = friends(2);
    stage.tick(30);
    const late = stage.enter("late");
    stage.tick(10);
    assert.ok(late.path.watching);
    const [first, second] = stage.screens as [Screen, Screen];
    const headers = headersIn(stage).length;
    warned(() => {
      for (const screen of [first, second]) stage.drop(screen, told);
      stage.tick(3);
      stage.room.rejoin(first.window);
      stage.tick(20);
      // 끊긴 것을 방이 모르는 동안에는 판을 가진 사람으로 보인다.
      assert.equal(first.path.lobby !== null, told);
      stage.room.rejoin(second.window);
      // 돌아온 사람의 옛 값에 대기가 풀리지 않는다.
      for (let i = 0; i < 20; i++) {
        stage.tick();
        if (told) assert.notEqual(first.path.lobby, null);
      }
    });
    stage.tick(100);
    assert.deepEqual([[...lobbies(stage)].sort(), headersIn(stage).length], [["guest", "guest", "host"], headers]);
    // 지켜보던 판도 거두고, 대기하는 동안에는 박자를 모으지 않는다.
    for (const { path } of stage.screens) assert.deepEqual([path.seen, path["kept"].length], [null, 0]);
    stage.screens.find(({ path }) => path.lobby === "host")!.path.start(true);
    stage.toRound(2);
    assert.deepEqual(agreed(stage.screens.map(({ path }) => seatsOf(path.play!))), [0, 1, 2]);
  }
});

test("방장이 바뀌는 때에 둘이 다르게 골라 시작해도 모두 같은 판에 서고, 뒤에 온 사람도 열린 판대로 이어진다", () => {
  for (const friendsOnly of [true, false]) {
    const stage = lobby(3, PRIVATE);
    const [old, heir] = stage.screens as [Screen, Screen];
    const wrote = [catchHeaders(old), catchHeaders(heir)];
    old.path.start(friendsOnly);
    stage.tick(2);
    stage.drop(old);
    stage.tick(2);
    heir.path.start(!friendsOnly);
    stage.tick(2);
    warned(() => stage.room.rejoin(old.window));
    stage.tick(3);
    forge(stage, wrote[0]![0]);
    stage.tick(2);
    // 열린 판에는 버려지고, 방에는 남는다.
    forge(stage, wrote[1]![0]);
    stage.tick(2);
    const count = friendsOnly ? 3 : RUNNERS;
    assert.equal(agreed(stage.screens.map(({ path }) => seatsOf(path.play!).length)), count);
    const late = stage.enter("late");
    stage.until(() => late.path.watching !== null);
    assert.equal(seatsOf(late.path.watching!).length, count);
    follows(late, heir);
    for (const screen of stage.screens.slice(0, 3)) stage.leave(screen);
    stage.tick(30);
    assert.deepEqual([late.path.lobby, late.path.play && seatsOf(late.path.play).length], friendsOnly ? ["host", null] : [null, RUNNERS]);
  }
});

test("열리지 못하고 대기로 돌아온 뒤 같은 번호의 다른 판 머리가 닿으면 따른다", () => {
  const stage = lobby(2, PRIVATE);
  const [old, heir] = stage.screens as [Screen, Screen];
  const wrote = [catchHeaders(old), catchHeaders(heir)];
  old.path.start(true);
  stage.tick(2);
  stage.leave(old);
  stage.tick(2);
  heir.path.start();
  stage.tick(2);
  forge(stage, wrote[0]![0]);
  stage.tick(2);
  assert.equal(heir.path.lobby, "host");
  forge(stage, wrote[1]![0]);
  stage.toRound(1);
  assert.equal(seatsOf(heir.path.play!).length, RUNNERS);
});

test("돌아온 대기에서도 3분을 두어도 방이 닫히지 않고, 방장만 300박자마다 1바이트를 보낸다", () => {
  const stage = friends(2);
  stage.leave(stage.screens[1]!);
  const [host] = stage.screens as [Screen];
  stage.until(() => host.path.lobby !== null);
  const guest = stage.enter("guest");
  stage.tick(1800);
  assert.deepEqual(stage.screens.map(({ window }) => window.phase), ["open", "open"]);
  const keeps = keepsIn(stage);
  assert.ok(keeps.length === 6 && keeps.every(({ sender, tick }) => sender === 0 && tick % KEEP_OPEN_TICKS === stage.room.delay));
  host.path.start(true);
  stage.until(() => guest.path.play !== null);
});

test("돌아온 대기를 몇 시간 열어 두어도 새로 온 사람과 끊겼다 돌아온 방장이 대기를 보고, 판 번호가 이어진다", () => {
  const stage = friends(2);
  const [host, gone] = stage.screens as [Screen, Screen];
  stage.leave(gone);
  stage.until(() => host.path.lobby !== null);
  const from = stage.room.now;
  // 여는 박자는 16비트라 55분부터 앞날로 읽힐 수 있고, 109분에 한 바퀴를 돈다.
  for (const minutes of [54, 55, 80, 109, 110, 165]) {
    stage.tick(minutes * 600 - (stage.room.now - from));
    const late = stage.enter("late");
    stage.tick(15);
    assert.deepEqual([lobbies(stage), late.path.result], [["host", "guest"], null], `${minutes}분`);
    stage.leave(late);
    stage.tick(3);
    stage.drop(host);
    stage.tick(3);
    warned(() => stage.room.rejoin(host.window));
    stage.tick(15);
    assert.deepEqual([lobbies(stage), host.path.result], [["host"], null], `${minutes}분`);
  }
  stage.tick(1300);
  assert.equal(host.window.phase, "open");
  stage.enter("friend");
  stage.tick(15);
  host.path.start(true);
  stage.toRound(3);
  assert.deepEqual(agreed(stage.screens.map(({ path }) => seatsOf(path.play!))), [0, 1]);
});

test("남들이 대기로 간 바로 그 박자에 돌아온 사람의 옛 값에 대기가 풀리지 않는다", () => {
  for (const delay of [1, 2, 4, 9]) {
    const stage = friends(2, { delay });
    const [first, second] = stage.screens as [Screen, Screen];
    const late = stage.enter("late");
    stage.until(() => late.path.watching !== null || stage.room.now > 60);
    warned(() => {
      for (const screen of [first, second]) stage.drop(screen);
      stage.until(() => late.path.lobby !== null);
      stage.room.rejoin(second.window);
      for (let i = 0; i < 30; i++) {
        stage.tick();
        assert.equal(late.path.lobby, "host", `지연 ${delay}, ${i}박자 뒤`);
      }
    });
  }
});

test("혼자 남은 결과가 끝나기 직전에 온 사람도 방장과 같은 박자에 대기를 본다", () => {
  const stage = friends(2);
  const [host, gone] = stage.screens as [Screen, Screen];
  stage.leave(gone);
  stage.until(() => host.path.result !== null && host.path.ticksToOpen(0) <= 1);
  stage.enter("late");
  stage.tick();
  assert.deepEqual(lobbies(stage), ["host", "guest"]);
});

test("대기 중에 이미 따르던 판 머리가 다시 닿아도 대기에 머문다", () => {
  const stage = friends(2);
  const [host, gone] = stage.screens as [Screen, Screen];
  stage.leave(gone);
  stage.until(() => host.path.lobby !== null);
  stage.enter("friend");
  stage.tick(15);
  forge(stage, host.window.shared[HEADER_KEY]);
  // 다시 따르면 둘이 있으므로 판이 저절로 열린다.
  for (let i = 0; i < 15; i++) {
    stage.tick();
    assert.deepEqual(lobbies(stage), ["host", "guest"]);
  }
});

test("왕복이 10박자보다 길어도 AI 없는 판을 뛰는 창은 대기로 가지 않는다", () => {
  const stage = friends(2, { delay: 14 });
  stage.until(() => {
    if (stage.screens.every(({ path }) => path.play && !path.play.next)) assert.deepEqual(lobbies(stage), [null, null]);
    return stage.screens.every(({ ended }) => ended[1]);
  });
  agreed(stage.screens.map(({ sums, ended }) => [sums[1], ended[1]]));
});

test("판을 가진 사람이 10박자 넘어 보이면 대기를 보던 사람도 그 판을 지켜본다", () => {
  const stage = friends(2, { delay: 14 });
  const late = stage.enter("late");
  stage.tick(12);
  assert.equal(late.path.lobby, "guest");
  // 왕복이 길면 기록이 오기 전에 다시 청해 끝내 받지 못한다.
  stage.room.delay = 2;
  stage.until(() => late.path.watching !== null);
  assert.equal(late.path.lobby, null);
  follows(late, stage.screens[0]!);
});

test("여는 박자 바로 앞에 말없이 다시 붙어 남의 열에만 든 사람은 대기로 가지 않고 그 판을 지켜본다", () => {
  const stage = friends(2);
  const [host, back] = stage.screens as [Screen, Screen];
  stage.until(() => host.path.result !== null && host.path.ticksToOpen(0) <= 1);
  stage.drop(back, false);
  warned(() => stage.room.rejoin(back.window));
  stage.until(() => {
    assert.equal(back.path.lobby, null);
    return back.path.watching?.number === 2;
  });
  assert.deepEqual([host.path.play!.number, seatsOf(host.path.play!), back.path.play], [2, [0, 1], null]);
});

// AI 없는 비밀방에서 아무나 들고 나고 끊기고 죽고 박자가 밀리기를 count박자. 여는 박자의 앞뒤에 더 자주 한다. 방장은 대기가 보이면 곧 시작을 누른다.
function mingle(seed: number, count: number) {
  const next = randomFrom(seed);
  const stage = new Stage(2 + next(3), { shared: { [ROOM_KEY]: writeRoom(seed, true) }, delay: 1 + next(4), firstTick: next(65536) }, true);
  const seen = [...stage.screens];
  const offline = new Map<Screen, number>();
  const held = new Map<Screen, number>();
  // 붙어서 제때 받는 창 가운데 하나는 판, 하나는 대기에 있거나, 아무것도 없는 창이 있는 채로 잇따라 보낸 박자
  const runs = { split: 0, blank: 0 };
  const longest = { split: 0, blank: 0 };
  // 대기로 돌아간 수
  let waits = 0;
  let quiet = 0;
  for (let n = 0; n < count; n++) {
    const header = readHeader(stage.room["held"].shared[HEADER_KEY], stage.room.tick);
    const near = header && Math.abs(((header.opensAt - stage.room.tick + 32768) & 65535) - 32768) <= 4;
    // 가끔 조용히 두고 모두 같은 화면에 모이는지 본다.
    if (quiet === 0 && next(150) === 0) quiet = 60;
    const dice = quiet > 0 ? 1000 : next(near ? 300 : 1200);
    const told = next(2) === 0;
    const one = stage.screens[next(stage.screens.length)]!;
    if (dice < 25 && stage.screens.length < 5) seen.push(stage.enter(`new-${seen.length}`));
    else if (stage.screens.length > 1 && !offline.has(one) && !held.has(one)) {
      if (dice < 60) stage.leave(one);
      else if (dice < 85) {
        stage.drop(one, told);
        offline.set(one, n + 1 + next(next(2) === 0 ? 4 : 40));
      } else if (dice < 95) {
        stage.die(one, told);
        seen.push(stage.revisit(one.window.me));
      } else if (dice < 105) {
        stage.hold(one);
        held.set(one, n + 1 + next(15));
      }
    }
    for (const [screen, until] of offline) if (until <= n && offline.delete(screen)) stage.room.rejoin(screen.window);
    for (const [screen, until] of held) if (until <= n && held.delete(screen)) stage.wake(screen);
    for (const { path } of stage.screens) if (path.lobby && next(6) === 0) path.start(true);
    const before = stage.screens.map(({ path }) => path.lobby);
    stage.tick();
    waits += stage.screens.filter(({ path }, i) => path.lobby && before[i] === null).length;
    const here = stage.screens.filter((screen) => !offline.has(screen) && !held.has(screen));
    const blank = here.some(({ path }) => !path.lobby && !path.seen && !path.result);
    runs.split = here.some(({ path }) => path.lobby) && here.some(({ path }) => path.seen && !path.result) ? runs.split + 1 : 0;
    runs.blank = blank ? runs.blank + 1 : 0;
    for (const key of ["split", "blank"] as const) longest[key] = Math.max(longest[key], runs[key]);
    if (quiet > 0 && --quiet === 0 && offline.size + held.size === 0) agreed(here.map(({ path }) => [path.lobby !== null, path["header"]?.number]));
  }
  return { seen, longest, waits };
}

test("마구 들고 나고 끊기는 AI 없는 비밀방에서 판이 갈리지 않고, 멈추지 않고, 모두 같은 화면에 모인다", () => {
  const went = { rounds: 0, waits: 0 };
  warned(() => {
    for (let seed = 1; seed <= 100; seed++) {
      const { seen, longest, waits } = mingle(seed, 900);
      went.waits += waits;
      assert.ok(longest.split <= 10 && longest.blank <= LONGEST_WAIT, `씨앗 ${seed}, ${JSON.stringify(longest)}`);
      for (const number of new Set(seen.flatMap(({ sums }) => Object.keys(sums).map(Number)))) {
        const stood = seen.filter(({ sums }) => sums[number]).sort((a, b) => b.sums[number]!.length - a.sums[number]!.length);
        went.rounds++;
        const [{ rows, sums }] = stood as [Screen];
        assert.ok(rows[number]!.length >= 2);
        for (const each of stood) {
          assert.deepEqual(each.rows[number]!.map(({ login }) => login), rows[number]!.map(({ login }) => login), `씨앗 ${seed}의 ${number}판`);
          assert.deepEqual(each.sums[number], sums[number]!.slice(0, each.sums[number]!.length), `씨앗 ${seed}의 ${number}판`);
        }
        agreed(stood.flatMap(({ ended }) => ended[number] ?? []));
      }
    }
  });
  assert.ok(went.rounds > 500 && went.waits > 500, JSON.stringify(went));
});
