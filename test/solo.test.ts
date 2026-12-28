import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";
import { bestWith } from "../src/news.ts";
import { RoundPath, type Play, type Result } from "../src/path.ts";
import type { Dir } from "../src/round.ts";
import { SoloRoom } from "../src/solo.ts";
import { RUNNERS } from "../src/tuning.ts";
import { readRoom, ROOM_KEY, writeRoom } from "../src/values.ts";
import { FakeRoom, type Window } from "./fake-room.ts";

const LONGEST_TICKS = 3000;

console.log = () => {};
// 앞 테스트의 방이 건 타이머가 섞이지 않게 한다.
beforeEach(() => {
  mock.restoreAll();
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout"] });
});

// 하는 동안 나온 경고를 모은다.
function warned(act: () => void) {
  const lines: string[] = [];
  const { warn } = console;
  console.warn = (line: string) => lines.push(line);
  try {
    act();
  } finally {
    console.warn = warn;
  }
  return lines;
}

// 화면 하나와 그 시계
class Alone {
  now = 5000;
  readonly room = new SoloRoom(() => this.now);
  readonly path: RoundPath;
  // 닿은 박자
  readonly ticks: number[] = [];
  // 방이 알린 것의 이름
  readonly told: string[] = [];
  readonly results: Result[] = [];
  // 판이 열린 박자에 하는 일
  arrange: (play: Play) => void = () => {};

  constructor(seed?: number) {
    if (seed !== undefined) this.room.setShared(ROOM_KEY, writeRoom(seed));
    this.path = new RoundPath(this.room, () => this.now);
    let before: Play | null = null;
    this.room.on("tick", (tick: number) => {
      this.ticks.push(tick);
      const { play, result } = this.path;
      if (play && play !== before) this.arrange(play);
      before = play;
      if (result && result !== this.results.at(-1)) this.results.push(result);
      assert.equal(this.path.away, false);
    });
    this.room.on("resync", () => assert.equal(this.path.away, false));
    for (const name of ["shared", "tick", "resync", "close"]) this.room.on(name, () => this.told.push(name));
  }

  // 타이머가 제때 온다.
  run(ms: number) {
    for (let i = 0; i < ms; i++) {
      this.now++;
      mock.timers.tick(1);
    }
  }
  // 시계만 가고 타이머는 오지 않는다.
  stall(ms: number) {
    this.now += ms;
  }
  until(done: () => boolean) {
    for (let n = 0; !done(); n++) {
      assert.ok(n < LONGEST_TICKS);
      this.run(100);
    }
  }
  toRound(number: number) {
    this.until(() => this.path.play?.number === number);
  }
}

// 첫 걸음에 판이 끝나고 내가 1등이 되게 한다.
const crownMe = (play: Play) => {
  for (const r of play.firm.round.runners) if (r.seat === null) r.rank = RUNNERS;
};
const mine = ({ path }: Alone) => [path.play!.me.carried, path.play!.me.streak];

test("방 없이 판이 끝까지 돌고 결과 5초 뒤 다음 판이 저절로 열린다. 사람은 나 하나고 이름은 나다", () => {
  const alone = new Alone();
  alone.toRound(1);
  assert.ok(alone.room.shared[ROOM_KEY] && readRoom(alone.room.shared[ROOM_KEY]) !== null);
  assert.ok(alone.ticks.length <= 4, `${alone.ticks.length}`);
  assert.equal(alone.path.play!.firm.round.runners.filter(({ seat }) => seat !== null).length, 1);
  alone.until(() => alone.path.result !== null);
  const endedAt = alone.ticks.length;
  const steps = alone.path.play!.firm.steps;
  assert.ok(steps > 50, `${steps}`);
  const { number, lines } = alone.path.result!;
  assert.deepEqual([number, lines.length, lines.filter((line) => line.mine).map(({ name }) => name)], [1, RUNNERS, ["나"]]);
  alone.toRound(2);
  assert.equal(alone.ticks.length - endedAt, 50);
  alone.until(() => alone.results.length === 2);
});

test("1등이면 점수와 연승을 안고 다음 판을 시작한다", () => {
  const alone = new Alone();
  alone.arrange = crownMe;
  alone.toRound(1);
  assert.deepEqual(mine(alone), [0, 0]);
  alone.toRound(2);
  assert.deepEqual(mine(alone), [20, 1]);
  alone.toRound(3);
  assert.deepEqual(mine(alone), [40, 2]);
  assert.equal(alone.results.reduce((best, result) => bestWith(result, best), 0), 40);
});

// 굳은 판의 걸음마다 합을 적으며, 정해진 걸음에 정해진 조작을 한다.
class Script {
  readonly sums: string[] = [];
  // 먹은 꺾기와 담 넘기의 수
  readonly eaten: Record<number, number> = {};
  private asked = -1;

  // 판이 끝났으면 참이다.
  follow(path: RoundPath) {
    const { play } = path;
    if (!play || play.number > 2) return play !== null;
    const { round, steps } = play.firm;
    this.eaten[play.number] = play.firm.eatenBy(play.me.seat!);
    const line = `${play.number} ${steps} ${round.checksum()}`;
    if (line !== this.sums.at(-1)) this.sums.push(line);
    if (play.next || steps === this.asked) return false;
    this.asked = steps;
    // 두 방의 왕복이 달라도 같은 걸음에 먹게 앞서 싣는다.
    path.foresee(steps + 3, () => {});
    if (steps === 0) path.ask(((play.me.dir + 1) % 4) as Dir);
    else if (steps % 7 === 0) path.ask(((play.ahead.runners[play.me.id]!.dir + 1) % 4) as Dir);
    else if (steps % 40 === 10) path.ask("jump");
    return false;
  }
}

test("같은 씨앗과 같은 입력이면 흉내 방에서 뛴 두 판과 걸음마다 합이 같다", () => {
  for (const seed of [20261227, 77]) {
    const alone = new Alone(seed);
    const solo = new Script();
    alone.until(() => solo.follow(alone.path));

    const room = new FakeRoom(1, { shared: { [ROOM_KEY]: writeRoom(seed) } });
    const [window] = room.windows as [Window];
    const path = new RoundPath(window, () => room.now * 100);
    const fake = new Script();
    while (!fake.follow(path)) {
      assert.ok(room.now < LONGEST_TICKS);
      window.receive(room.close());
    }
    assert.ok(solo.sums.length > 100, `${solo.sums.length}`);
    assert.deepEqual(solo.sums, fake.sums);
    assert.ok(Object.values(solo.eaten).every((count) => count >= 2), JSON.stringify(solo.eaten));
  }
});

test("쓴 값은 다음 박자에 공유 값, 상태 값, 박자의 차례로 돌아온다. 여러 번 쓴 상태 값은 마지막 것만 남는다", () => {
  let now = 0;
  const room = new SoloRoom(() => now);
  const told: unknown[] = [];
  const state = () => (room.states[0]?.[0] as Uint8Array | undefined)?.[0];
  room.on("shared", (key: number, value: Uint8Array) => told.push(["shared", key, value[0], room.shared[key] === value, state()]));
  room.on("tick", (tick: number) => {
    told.push(["tick", tick, state()]);
    if (tick === 1) {
      room.set(0, Uint8Array.of(7));
      room.setShared(1, Uint8Array.of(8));
    }
  });
  room.set(0, Uint8Array.of(1));
  room.set(0, Uint8Array.of(2));
  room.setShared(0, Uint8Array.of(3));
  room.setShared(1, Uint8Array.of(4));
  assert.deepEqual([told, room.states, room.shared], [[], {}, {}]);
  // 한꺼번에 내는 박자 사이에서도 다음 박자다.
  now = 200;
  mock.timers.tick(200);
  assert.deepEqual(told, [
    ["shared", 0, 3, true, undefined], ["shared", 1, 4, true, undefined], ["tick", 1, 2],
    ["shared", 1, 8, true, 2], ["tick", 2, 7],
  ]);
  room.leave();
});

test("박자는 지난 시간으로 센다. 타이머가 늦거나 일러도 시계와 맞고, 박자가 제때 난다", () => {
  const alone = new Alone();
  alone.run(99);
  assert.deepEqual(alone.ticks, []);
  alone.run(1);
  assert.deepEqual(alone.ticks, [1]);
  // 늦게 온 뒤에도 다음 박자의 때는 밀리지 않는다.
  for (let tick = 2; tick <= 11; tick++) {
    alone.stall(40);
    alone.run(59);
    assert.equal(alone.ticks.length, tick - 1);
    alone.run(41);
    assert.equal(alone.ticks.length, tick);
    alone.run(60);
    assert.equal(alone.ticks.length, ++tick);
  }
  // 타이머가 이르면 내지 않고 다시 기다린다.
  mock.timers.tick(100);
  assert.equal(alone.ticks.length, 11);
  alone.run(100);
  assert.deepEqual(alone.ticks, Array.from({ length: 12 }, (_, i) => i + 1));
});

// 판이 도는 걸음 5까지 간다. 앞 판에서 점수를 안고 왔다.
function running(seed?: number) {
  const alone = new Alone(seed);
  alone.arrange = (play) => play.number === 1 && crownMe(play);
  alone.toRound(2);
  alone.until(() => alone.path.play!.firm.steps === 5);
  assert.deepEqual(mine(alone), [20, 1]);
  return alone;
}

test("타이머가 10초 오지 않다 오면 밀린 박자가 한꺼번에 나고 하던 판이 이어진다. 멈추지 않은 판과 합이 같다", () => {
  const alone = running(20261227);
  const play = alone.path.play!;
  const before = alone.ticks.length;
  alone.stall(10_000);
  // 처음 온 타이머 하나가 밀린 것을 모두 내고 다음 것을 한 번 건다. 박자마다 걸면 타이머가 드물게 올 때 점점 밀린다.
  const waits = mock.method(globalThis, "setTimeout");
  while (alone.ticks.length === before) alone.run(1);
  const armed = waits.mock.callCount();
  waits.mock.restore();
  assert.equal(armed, 1);
  assert.equal(alone.ticks.length - before, 101);
  const seen = running(20261227);
  seen.run(10_100);
  assert.equal(alone.path.play, play);
  assert.ok(play.firm.steps > 60);
  assert.deepEqual(mine(alone), [20, 1]);
  assert.deepEqual([play.firm.steps, play.firm.round.checksum()], [seen.path.play!.firm.steps, seen.path.play!.firm.round.checksum()]);
});

test("타이머가 1초마다 오면 60초가 지나도 하던 판이 버려지지 않고, 멈추지 않은 판과 합이 같다", () => {
  const alone = running(20261227);
  const before = alone.ticks.length;
  for (let i = 0; i < 60; i++) {
    alone.stall(1000);
    mock.timers.tick(100);
  }
  assert.equal(alone.ticks.length - before, 600);
  assert.ok(!alone.told.includes("resync"));
  const seen = running(20261227);
  seen.run(60_000);
  const stateOf = ({ path }: Alone) => [path.play!.number, path.play!.firm.steps, path.play!.firm.round.checksum()];
  assert.deepEqual(stateOf(alone), stateOf(seen));
});

test("타이머가 20초 오지 않다 오면 하던 판을 버리고 1초 남짓 뒤 새 판이 열린다. 점수와 연승은 없고, 끊긴 것으로 보이지 않는다", () => {
  const alone = running();
  const looked = alone.path.play!.me.look;
  const before = alone.ticks.length;
  alone.stall(20_000);
  assert.deepEqual(warned(() => alone.run(100)), ["판을 내놓는다: 다시 붙었다"]);
  assert.deepEqual([alone.path.play, alone.path.result, alone.path.away], [null, null, false]);
  assert.ok(alone.ticks.length - before <= 1);
  alone.run(1300);
  assert.equal(alone.path.play!.number, 3);
  assert.deepEqual(mine(alone), [0, 0]);
  assert.equal(alone.path.play!.me.look, looked);
  // 새 판은 시계와 맞게 간다.
  const opened = alone.ticks.length;
  alone.run(5000);
  assert.equal(alone.ticks.length - opened, 50);
  assert.ok(alone.path.play!.firm.steps > 0);
});

test("150박자까지 밀리면 이어지고, 하나라도 더 밀리면 버린다", () => {
  for (const [behind, stays] of [[150, true], [151, false]] as const) {
    const alone = running();
    const { play } = alone.path;
    const before = alone.ticks.length;
    alone.now += behind * 100;
    warned(() => mock.timers.tick(100));
    assert.equal(alone.path.play === play, stays, `${behind}박자`);
    assert.equal(alone.ticks.length - before, stays ? 150 : 0);
  }
});

test("결과가 보일 때나 판이 끝난 바로 그 박자에 멈춰도, 몇 시간을 멈춰도 안고 가지 않는 새 판이 곧 열린다", () => {
  for (const after of [0, 1, 30, 49]) {
    for (const seconds of [16, 20, 3600, 6000, 6554, 20_000]) {
      const alone = new Alone();
      alone.arrange = (play) => play.number === 1 && crownMe(play);
      alone.until(() => alone.path.result !== null);
      alone.run(after * 100);
      alone.stall(seconds * 1000);
      warned(() => alone.run(1500));
      const what = `끝난 지 ${after}박자, ${seconds}초`;
      assert.ok(alone.path.play, what);
      assert.deepEqual([alone.path.play!.number, ...mine(alone)], [3, 0, 0], what);
      assert.equal(alone.results.length, 1, what);
    }
  }
});

test("씨앗이나 첫 판 머리가 돌아오기 전에 20초를 멈춰도 새 판이 열린다", () => {
  for (const ticks of [0, 1, 2]) {
    const alone = new Alone();
    alone.run(ticks * 100);
    alone.stall(20_000);
    warned(() => alone.run(2000));
    assert.ok(alone.path.play, `${ticks}박자`);
  }
});

// 그만두고, 그때부터 알린 것과 건 타이머를 told에 적는다.
function leave({ room, told }: Alone) {
  told.length = 0;
  mock.method(globalThis, "setTimeout", () => told.push("timer"));
  room.leave();
}

for (const [late, stalled] of [["제때", 0], ["20초 늦게", 20_000]] as const) {
  test(`그만두면 방이 닫힌 것으로 알리고, 걸려 있던 타이머가 ${late} 와도 아무것도 더 알리지 않는다`, () => {
    const alone = running();
    const reasons: string[] = [];
    alone.room.on("close", (reason: string) => reasons.push(reason));
    assert.deepEqual(warned(() => leave(alone)), ["방이 닫혔다: left"]);
    assert.deepEqual([reasons, alone.path.play, alone.path.result], [["left"], null, null]);
    alone.stall(stalled);
    alone.run(3000);
    assert.deepEqual(alone.told, ["close"]);
  });
}

for (const [when, name, stalled] of [
  ["박자를 듣다", "tick", 0],
  ["밀린 박자를 한꺼번에 내다 첫 박자에서", "tick", 10_000],
  ["공유 값 둘 가운데 첫째를 듣다", "shared", 0],
  ["다시 붙은 것을 듣다", "resync", 20_000],
] as const) {
  test(`${when} 그만두면 닫힌 것만 알리고 타이머를 걸지 않는다`, () => {
    const alone = new Alone();
    alone.run(500);
    alone.room.setShared(2, Uint8Array.of(1));
    alone.room.setShared(3, Uint8Array.of(1));
    let left = false;
    alone.room.on(name, () => {
      if (!left) leave(alone);
      left = true;
    });
    // 그만두는 귀보다 뒤에 듣는 귀
    alone.room.on(name, () => alone.told.push(`뒤의 귀 ${name}`));
    alone.stall(stalled);
    warned(() => alone.run(3000));
    assert.deepEqual([left, alone.told], [true, ["close"]]);
  });
}

test("닫힌 것을 듣다 또 그만둬도, 그 뒤에 또 그만둬도 닫힌 것은 한 번만 알린다", () => {
  const alone = new Alone();
  alone.room.on("close", () => alone.room.leave());
  alone.run(500);
  warned(() => {
    alone.room.leave();
    alone.room.leave();
  });
  assert.equal(alone.told.filter((name) => name === "close").length, 1);
});
