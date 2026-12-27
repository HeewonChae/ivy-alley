import assert from "node:assert/strict";
import test from "node:test";
import { RoundPath, type Play, type Player, type Result } from "../src/path.ts";
import type { Dir } from "../src/round.ts";
import { AI_NAMES, RUNNERS } from "../src/tuning.ts";
import { HEADER_KEY, readHeader, readRoom, ROOM_KEY, writeHeader, writeRoom, type RoundHeader } from "../src/values.ts";
import { FakeRoom, type Window } from "./fake-room.ts";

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

  tick(count = 1) {
    for (let i = 0; i < count; i++) {
      const bundle = this.room.close();
      for (const screen of this.screens) {
        const { window, path, opened, rows, sums, ended, results } = screen;
        const before = path.play;
        const steps = before?.firm.steps;
        window.receive(bundle);
        const { play, result } = path;
        if (result) results[result.number] = result;
        if (!play) continue;
        if (play !== before) {
          opened[play.number] = this.room.now;
          rows[play.number] = play.row;
          sums[play.number] = [];
          this.arrange(play);
        } else if (play.firm.steps !== steps) sums[play.number]!.push(play.firm.round.checksum());
        if (play.next) ended[play.number] = String(writeHeader(play.next));
      }
    }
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

test("박자가 열 박자 넘게 밀려 온 창은 따라잡을 때까지 판 머리를 쓰지 않는다", () => {
  for (const [ms, writes] of [[900, true], [1300, false]] as const) {
    const room = new FakeRoom(1);
    let now = 0;
    const path = new RoundPath(room.windows[0]!, () => now);
    const tick = (late: number) => {
      const bundle = room.close();
      now = room.now * 100 + late;
      room.windows[0]!.receive(bundle);
    };
    while (!path.play) tick(0);
    crownAi(path.play);
    // 끝나는 박자부터 밀린다.
    for (let i = 0; i < 21; i++) tick(0);
    assert.equal(path.play.next, null);
    const before = room.windows[0]!.shared[HEADER_KEY];
    tick(ms);
    tick(ms);
    assert.ok(path.play.next);
    assert.equal(room.windows[0]!.shared[HEADER_KEY] !== before, writes);
    tick(0);
    tick(0);
    assert.equal(readHeader(room.windows[0]!.shared[HEADER_KEY], 0)!.number, 2);
  }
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

test("판이 열린 뒤에 같은 번호로 여는 박자를 뒤로 둔 판 머리가 오면, 모든 창이 하던 판을 버리고 그 박자에 같은 판을 연다", () => {
  const stage = new Stage(2);
  stage.toRound(1);
  stage.tick(30);
  const opens = stage.room.now + 20;
  forge(stage, writeHeader({ ...FIRST, opensAt: opens }));
  stage.tick();
  for (const { path } of stage.screens) assert.deepEqual([path.play, path.result], [null, null]);
  stage.enter("late");
  stage.toRound(1);
  assert.equal(stage.room.now, opens);
  stage.until(() => stage.screens.every(({ ended }) => ended[1]));
  assert.equal(agreed(stage.screens.map(({ rows, sums, ended }) => ({ row: rows[1], sums: sums[1], ended: ended[1] }))).row!.length, 3);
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
