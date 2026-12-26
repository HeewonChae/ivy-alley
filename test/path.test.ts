import assert from "node:assert/strict";
import test from "node:test";
import { RoundPath } from "../src/path.ts";
import { ahead, JUMP_COOLDOWN_STEPS, type Dir, type Move, type Round } from "../src/round.ts";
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
// 앞섬이 없는 화면처럼 앞선 판을 굳은 판의 걸음에 맞춘다.
function receive(path: RoundPath, window: Window, bundle: Bundle) {
  window.receive(bundle);
  if (path.firm) path.foresee(path.firm.steps, () => {});
}
function hear(path: RoundPath, window: Window, bundle: Bundle, sums: number[]) {
  const before = path.firm?.steps ?? 0;
  receive(path, window, bundle);
  if (path.firm && path.firm.steps > before) sums.push(path.firm.round.checksum());
}

function runTo(room: FakeRoom, paths: RoundPath[], step: number) {
  while ((paths[0]!.firm?.steps ?? -1) < step) {
    assert.ok(room.now < LONGEST_TICKS);
    const bundle = room.close();
    room.windows.forEach((window, i) => receive(paths[i]!, window, bundle));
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
    seen.push([paths[1]!.firm!.steps, paths[1]!.firm!.eatenBy(0), mine.dir, mine.cooldown]);
  }
  // 걸음 2에 꺾고, 3에 넘고, 떠 있다 6에 되꺾는다.
  assert.deepEqual(seen, [[2, 1, turn, 0], [3, 2, turn, 59], [4, 2, turn, 58], [5, 2, turn, 57], [6, 3, dir, 56], [7, 3, dir, 55], [8, 3, dir, 54], [9, 3, dir, 53]]);
});

// 누른 뒤 방에 실린 입력의 걸음. 받지 않아 보내지 않았으면 null
function press(room: FakeRoom, path: RoundPath, move: Move) {
  const before = room.sent.length;
  assert.equal(path.ask(move), room.sent.length > before);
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

test("담 넘기는 누른 때가 아니라 먹을 걸음에 쿨타임이 끝나 있으면 받는다", () => {
  for (const [cooldown, taken] of [[1, [2, 3]], [2, null]] as const) {
    const room = new FakeRoom(1);
    const paths = room.windows.map((window) => new RoundPath(window));
    const path = paths[0]!;
    runTo(room, paths, 1);
    path.me.cooldown = cooldown;
    path.foresee(1, () => {});
    assert.equal(press(room, path, "jump"), null);
    assert.deepEqual(press(room, path, ((path.me.dir + 1) % 4) as Dir), [2]);
    // 꺾기 뒤라 걸음 3에 먹는다.
    assert.deepEqual(press(room, path, "jump"), taken);
    runTo(room, paths, 3);
    assert.equal(path.me.inAir, taken !== null);
  }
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

// 시간을 흘려 화면까지 돌린다. 보낸 것은 200~300ms 뒤에 돌아오고, late(n)은 박자 n이 창에 늦게 닿는 만큼(ms)이다.
function watch(seats: number, late: (n: number) => number, press: (path: RoundPath, at: number, i: number) => Move | null) {
  const FRAME_MS = 1000 / 60;
  let now = 0;
  const room = new FakeRoom(seats, { delay: 3 });
  const screens = room.windows.map((window) => ({
    window, path: new RoundPath(window, () => now), coming: [] as { at: number; bundle: Bundle }[], at: 0,
    drawn: new Map<number, number[]>(), firm: new Map<number, number[]>(),
  }));
  const placeOf = (round: Round, seat: number) => {
    const { x, y, cooldown } = round.runners.find((r) => r.seat === seat)!;
    return [x, y, cooldown];
  };
  for (let n = 1; !screens.every(({ path }) => path.firm?.round.ended); n++) {
    assert.ok(n < LONGEST_TICKS);
    now = n * 100;
    const bundle = room.close();
    for (const { coming } of screens) coming.push({ at: Math.max(now + late(n), coming.at(-1)?.at ?? 0), bundle });
    for (let frame = Math.ceil(now / FRAME_MS) * FRAME_MS; frame < now + 100 - 1e-6; frame += FRAME_MS) {
      screens.forEach((screen, i) => {
        const { path, window, coming, drawn, firm } = screen;
        const alive = () => path.firm && path.me.rank === null;
        while (coming[0] && coming[0].at <= frame) {
          now = coming[0].at;
          window.receive(coming.shift()!.bundle);
          if (alive()) firm.set(path.firm!.steps, placeOf(path.firm!.round, i));
        }
        now = frame;
        if (!path.firm) return;
        screen.at = path.look(now, FRAME_MS / 1000, false);
        path.foresee(Math.floor(screen.at), () => {});
        if (path.ahead.runners[path.me.id]!.rank === null) drawn.set(path.aheadSteps, placeOf(path.ahead, i));
        const move = alive() ? press(path, screen.at, i) : null;
        if (move !== null) path.ask(move);
      });
      now = n * 100;
    }
  }
  return screens;
}
// 두 칸 앞이 막히면 꺾는 사람. 화면에 보이는 앞선 판만 본다.
function dodgeSeen(path: RoundPath): Move | null {
  const me = path.ahead.runners[path.me.id]!;
  if (path.aheadSteps === 0 || me.airLeft > 0) return null;
  const open = (dir: Dir, by = 1) => {
    const p = ahead(me, dir, by);
    return path.ahead["cells"][(p.y + 1) * (GRID_CELLS + 2) + p.x + 1] === 0;
  };
  if (open(me.dir) && open(me.dir, 2)) return null;
  const side = [1, 3].map((turn) => ((me.dir + turn) % 4) as Dir).find((dir) => open(dir));
  return side ?? (open(me.dir) ? null : "jump");
}

for (const [name, late] of [["고르게", () => 0], ["0~60ms 흔들려", (n: number) => (n * 37) % 61]] as const) {
  test(`왕복 200ms의 방에 박자가 ${name} 닿을 때, 혼자 뛴 판은 누른 것이 모두 제때 먹고 그린 칸과 쿨타임이 굳은 판과 걸음마다 같다`, () => {
    const [{ path, drawn, firm }] = watch(1, late, dodgeSeen) as [ReturnType<typeof watch>[number]];
    assert.ok(path.tally.pressed > 5);
    assert.equal(path.tally.onTime, path.tally.pressed);
    assert.ok(firm.size > 60);
    for (const [step, place] of firm) if (step > 0) assert.deepEqual(drawn.get(step), place, `걸음 ${step}`);
  });
}

test("화면에 쿨타임이 끝난 것으로 보이면 누른 담 넘기를 다음 걸음에 먹고, 아직 도는 것으로 보이면 받지 않는다", () => {
  const jumped: number[] = [];
  const [{ path, drawn, firm }] = watch(1, (n) => (n * 37) % 61, (path) => {
    const { waiting, kept } = path["inputs"];
    const { cooldown, rank } = path.ahead.runners[path.me.id]!;
    if (rank === null && waiting.length === 0) {
      const before = kept.length;
      path.ask("jump");
      assert.equal(kept.length > before, cooldown === 0, `걸음 ${path.aheadSteps}`);
      if (kept.length > before) jumped.push(kept.at(-1)!.step);
    }
    return dodgeSeen(path);
  }) as [ReturnType<typeof watch>[number]];
  assert.deepEqual(jumped, [1, 1 + JUMP_COOLDOWN_STEPS]);
  assert.equal(path.tally.onTime, path.tally.pressed);
  for (const step of jumped) assert.equal(firm.get(step)![2], JUMP_COOLDOWN_STEPS - 1);
  for (const [step, place] of firm) if (step > 0) assert.deepEqual(drawn.get(step), place, `걸음 ${step}`);
});

test("화면에서 출발하기 바로 앞에 고른 쪽과 담 넘기가 첫 걸음에 먹는다", () => {
  const chosen: Dir[] = [];
  const [{ path, drawn, firm }] = watch(1, () => 0, (path, at) => {
    // 다음 프레임이면 화면이 첫 걸음을 간다.
    if (path.aheadSteps > 0 || at < 0.9 || chosen.length > 0) return null;
    chosen.push(((path.me.dir + 2) % 4) as Dir);
    path.ask(chosen[0]!);
    return "jump";
  }) as [ReturnType<typeof watch>[number]];
  assert.deepEqual([path.tally.pressed, path.tally.onTime], [1, 1]);
  const [x, y] = firm.get(0)!;
  assert.deepEqual(firm.get(1), [...Object.values(ahead({ x: x!, y: y! }, chosen[0]!)), JUMP_COOLDOWN_STEPS - 1]);
  assert.deepEqual(drawn.get(1), firm.get(1));
});

test("화면이 앞서 있어도 꺾기 둘을 이어 받고, 앞선 판이 먹은 것은 세지 않는다", () => {
  const taken: (number | null)[] = [];
  watch(1, () => 0, (path, at) => {
    if (at < 4 || taken.length === 4) return null;
    const { dir } = path.ahead.runners[path.me.id]!;
    if (taken.length === 0) {
      const inputs = path["inputs"];
      const before = inputs.kept.length;
      for (const turn of [1, 2, 3]) {
        path.ask(((dir + turn) % 4) as Dir);
        taken.push(inputs.kept.length - before);
      }
    } else if (path.aheadSteps === 6) {
      // 앞선 판은 둘을 먹었고 굳은 판은 아직이다.
      assert.ok(path["inputs"].kept.length > 0);
      const before = path["inputs"].kept.length;
      path.ask(((dir + 1) % 4) as Dir);
      taken.push(path["inputs"].kept.length - before);
    }
    return null;
  });
  assert.deepEqual(taken, [1, 2, 2, 1]);
});

test("두 창이 앞서 그리며 뛰어도 굳은 판의 걸음마다 자리가 같다", () => {
  const screens = watch(2, (n) => (n * 53) % 41, dodgeSeen);
  assert.equal(screens[0]!.path.firm!.round.checksum(), screens[1]!.path.firm!.round.checksum());
  for (const { path } of screens) assert.equal(path.tally.onTime, path.tally.pressed);
});

test("재는 신호는 프레임을 그리는 동안에만 0.4~0.6초마다 보내고, 탈락하면 그친다", () => {
  let now = 0;
  const room = new FakeRoom(1, { delay: 3 });
  const path = new RoundPath(room.windows[0]!, () => now);
  const tickTo = (step: number) => {
    while ((path.firm?.steps ?? -1) < step) {
      assert.ok(room.now < LONGEST_TICKS);
      now += 100;
      room.windows[0]!.receive(room.close());
    }
  };
  tickTo(1);
  const pinged = (frames: number) => {
    const before = room.sent.length + room.log.reduce((n, bundle) => n + bundle.states.size, 0);
    for (let i = 0; i < frames; i++) path.look((now += 16), 0.016, false);
    return room.sent.length + room.log.reduce((n, bundle) => n + bundle.states.size, 0) - before;
  };
  tickTo(20);
  assert.equal(room.sent.length, 0);
  // 6초
  const sent = pinged(375);
  assert.ok(sent >= 10 && sent <= 15, `${sent}`);
  path.me.rank = 5;
  assert.equal(pinged(375), 0);
});

// 박자마다 제때 듣는 창 하나. 마지막 박자의 때를 함께 준다.
function listening(seats = 1) {
  const room = new FakeRoom(seats, { delay: 3 });
  let now = 0;
  const paths = room.windows.map((window) => new RoundPath(window, () => now));
  const tick = (count: number, late: (i: number) => number = () => 0) => {
    for (let i = 0; i < count; i++) {
      const bundle = room.close();
      now = room.now * 100 + late(i);
      for (const window of room.windows) window.receive(bundle);
    }
  };
  return { room, paths, path: paths[0]!, tick, at: (time: number) => (now = time) };
}
const shows = (value: number, wanted: number) => assert.ok(Math.abs(value - wanted) < 0.01, `${value}, 바란 값 ${wanted}`);

test("화면은 지금의 박자보다 앞섬만큼 앞선 걸음을 그리고, 가렸다 열면 지금의 걸음으로 건너뛴다", () => {
  const { path, tick } = listening();
  tick(OPENS_AT + 26);
  const lead = () => (path["clock"].leadMs * 6) / 1000;
  const first = path.look(12600, 0, false);
  shows(first, 3.6 + lead());
  // 열 박자씩 몰려와 시계의 평균이 늦어진다.
  tick(40, (i) => (9 - (i % 10)) * 100);
  assert.ok(path.look(16600, 0, false) < 27.5);
  shows(path.look(16600, 0, true), 27.6 + lead());
  // 가렸다 열 때만 앞에 그린 걸음보다 뒤로도 간다.
  shows(path.look(16500, 0, false), 27.6 + lead());
  shows(path.look(16500, 0, true), 27 + lead());
});

for (const ms of [500, 700, 900]) {
  test(`박자가 ${ms}ms 멈췄다 한꺼번에 닿아도 화면의 걸음은 뒤로 가지 않는다`, () => {
    const { room, path, tick, at } = listening();
    tick(OPENS_AT + 30);
    let shown = 0;
    // 다음 박자가 닿기 앞까지 그린다.
    const drawTo = (end: number) => {
      for (let now = room.now * 100 + 5; now < end; now += 1000 / 60) {
        at(now);
        const step = path.look(now, 1 / 60, false);
        assert.ok(step >= shown, `${now}ms에 ${shown}에서 ${step}`);
        shown = step;
      }
    };
    for (let i = 0; i < 20; i++) {
      drawTo((room.now + 1) * 100);
      tick(1);
    }
    const count = ms / 100;
    drawTo((room.now + count) * 100);
    tick(count, (i) => (count - 1 - i) * 100);
    for (let i = 0; i < 20; i++) {
      drawTo((room.now + 1) * 100);
      tick(1);
    }
    // 멈춰 서지 않고 지금의 걸음을 따라온다.
    assert.ok(Math.abs(shown - ((room.now - OPENS_AT - 20) * 6) / 10 - (path["clock"].leadMs * 6) / 1000) < 0.6, `${shown}`);
  });
}

test("왕복은 보낸 값이 돌아온 박자마다 한 번씩만 잰다", () => {
  const { path, tick, at } = listening();
  tick(OPENS_AT + 6);
  at(10650);
  path["send"]();
  tick(20);
  assert.deepEqual(path["clock"]["roundTrips"].map(Math.round), [300, 250]);
});

test("왕복이 갑자기 늘면 누른 것이 늦게 먹고, 여유가 는다", () => {
  const { room, path, tick } = listening();
  tick(OPENS_AT + 26);
  room.delay = 9;
  path.foresee(4, () => {});
  path.ask(((path.me.dir + 1) % 4) as Dir);
  tick(12);
  assert.deepEqual([path.tally.pressed, path.tally.onTime, path["clock"]["marginMs"]], [1, 0, 50]);
});

test("남의 꺾기가 먹을 걸음보다 먼저 닿으면 앞선 판에도 그 걸음에 꺾인다", () => {
  const { paths, tick } = listening(2);
  tick(OPENS_AT + 26);
  const [mine, other] = paths as [RoundPath, RoundPath];
  const turn = ((other.me.dir + 1) % 4) as Dir;
  // 걸음 7에 먹을 꺾기가 걸음 5의 박자에 닿는다.
  other.foresee(6, () => {});
  other.ask(turn);
  tick(3);
  assert.equal(mine.firm!.steps, 5);
  const dirs: Dir[] = [];
  mine.foresee(7, (round) => dirs.push(round.runners[1]!.dir));
  assert.deepEqual([mine.firm!.round.runners[1]!.dir, dirs], [other.me.dir, [other.me.dir, turn]]);
});

test("박자가 끊겨 먹지 못한 입력이 쌓여도 상태 값에 실을 수 있는 여덟 개까지만 받는다", () => {
  const { room, path, tick } = listening();
  tick(OPENS_AT + 6);
  path.ask(2);
  tick(16);
  const { dir } = path.me;
  assert.equal(dir, 2);
  // 걸음마다 번갈아 꺾어 계단처럼 간다.
  for (let step = 1; step <= 12; step++) {
    path.foresee(step, () => {});
    path.ask(((dir + (step % 2)) % 4) as Dir);
  }
  assert.equal(readState(room.sent.at(-1)!.value)!.inputs.length, 8);
});
