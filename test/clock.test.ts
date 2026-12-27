import assert from "node:assert/strict";
import test from "node:test";
import { ScreenClock } from "../src/clock.ts";
import { LEAD_MARGIN_MAX_MS, LEAD_MARGIN_MS, LEAD_MAX_MS } from "../src/tuning.ts";

const near = (value: number, wanted: number, within: number) => assert.ok(Math.abs(value - wanted) <= within, `${value}, 바란 값 ${wanted}`);
// 박자 n이 100n + late(n)에 닿는 화면
function hearTo(clock: ScreenClock, from: number, to: number, late: (n: number) => number = () => 0) {
  for (let n = from; n <= to; n++) clock.hear(n, n * 100 + late(n));
}
// 박자 0부터 고르게 들은 시계에 왕복을 하나씩 잰다.
function measured(roundTrips: number[]) {
  const clock = new ScreenClock();
  hearTo(clock, 0, 50);
  roundTrips.forEach((ms, i) => {
    clock.sent(i, 5000 - ms);
    clock.returned(i, 50);
  });
  return clock;
}

test("시계는 박자 하나가 늦게 닿거나 여럿이 몰려와도 튀지 않는다", () => {
  const clock = new ScreenClock();
  hearTo(clock, 0, 100);
  const lead = clock.tickAt(10000) - 100;
  clock.hear(101, 10100 + 80);
  near(clock.tickAt(10200) - 102, lead, 0.02);
  // 박자 넷이 멈췄다가 한꺼번에 닿는다.
  near(clock.tickAt(10550) - 105.5, lead, 0.02);
  for (const n of [102, 103, 104, 105]) clock.hear(n, 10560);
  near(clock.tickAt(10600) - 106, lead, 0.2);
});

test("박자가 오래 밀렸다 몰려오면 시계는 마지막 박자에 바로 맞고, 보통의 흔들림에는 건너뛰지 않는다", () => {
  for (const held of [20, 30, 50]) {
    const clock = new ScreenClock();
    hearTo(clock, 0, 100);
    const lead = clock.tickAt(10000) - 100;
    hearTo(clock, 101, 100 + held, (n) => (100 + held - n) * 100);
    near(clock.tickAt(10000 + held * 100) - 100 - held, lead, 0.001);
  }
  const clock = new ScreenClock();
  hearTo(clock, 0, 50);
  for (let n = 51; n <= 400; n++) {
    const before = clock.tickAt(n * 100 + 100);
    clock.hear(n, n * 100 + (n * 37) % 131);
    near(clock.tickAt(n * 100 + 100), before, 0.03);
  }
});

test("박자가 1초 넘게 끊기면 화면도 멈춘다", () => {
  const clock = new ScreenClock();
  hearTo(clock, 0, 50);
  assert.equal(clock.tickAt(6000), clock.tickAt(9000));
});

test("건너뛰면 마지막에 닿은 박자에 바로 맞고, 앞섬은 새로 잴 때까지 그대로다", () => {
  const clock = measured([200]);
  clock.moveLead(0, false);
  const lead = clock.leadMs;
  // 가린 동안 박자가 늦게 닿고, 그때 잰 왕복은 크게 잡힌다.
  hearTo(clock, 51, 200, (n) => (n < 200 ? 140 : 0));
  for (let i = 0; i < 8; i++) {
    clock.sent(i, 19700);
    clock.returned(i, 200);
  }
  near(clock.tickAt(20000), 200 + lead / 100 - 1.3, 0.1);
  clock.jump();
  clock.moveLead(60, true);
  near(clock.tickAt(20000), 200 + lead / 100, 0.001);
});

test("앞섬은 최근 여덟 왕복 가운데 가장 작은 것에 여유를 더하고, 상한을 넘지 않는다", () => {
  const leadOf = (roundTrips: number[]) => {
    const clock = measured(roundTrips);
    clock.moveLead(0, false);
    return clock.leadMs;
  };
  near(leadOf([250, 210, 290]), 210 + LEAD_MARGIN_MS, 0.001);
  near(leadOf([100, 250, 250, 250, 250, 250, 250, 250, 230]), 230 + LEAD_MARGIN_MS, 0.001);
  assert.equal(leadOf([390]), LEAD_MAX_MS);
});

test("왕복은 같은 번호로 마지막에 보낸 때에서 재고, 모르는 번호는 재지 않는다", () => {
  const clock = new ScreenClock();
  hearTo(clock, 0, 50);
  clock.returned(7, 50);
  assert.equal(clock.roundTripMs, null);
  clock.sent(7, 1000);
  clock.sent(7, 4850);
  clock.returned(7, 50);
  near(clock.roundTripMs!, 150, 0.001);
});

test("늦게 먹으면 여유가 20씩 늘고 제때 먹으면 0.5씩 주는데, 정한 폭을 벗어나지 않는다", () => {
  const clock = measured([200]);
  const margin = () => (clock.moveLead(0, false), clock.leadMs - 200);
  clock.ate(true);
  near(margin(), LEAD_MARGIN_MS, 0.001);
  clock.ate(false);
  near(margin(), LEAD_MARGIN_MS + 20, 0.001);
  clock.ate(true);
  near(margin(), LEAD_MARGIN_MS + 19.5, 0.001);
  for (let i = 0; i < 9; i++) clock.ate(false);
  near(margin(), LEAD_MARGIN_MAX_MS, 0.001);
});

test("달리는 동안 앞섬은 1초에 20ms까지만 옮기고, 화면의 빠르기는 2% 안에서만 달라진다", () => {
  for (const [from, to] of [[200, 300], [300, 200]] as const) {
    const clock = measured([from]);
    clock.moveLead(0, false);
    for (let i = 0; i < 8; i++) {
      clock.sent(i, 5000 - to);
      clock.returned(i, 50);
    }
    let before = clock.tickAt(5000);
    for (let i = 1; i <= 60; i++) {
      clock.moveLead(1 / 60, true);
      const at = clock.tickAt(5000 + (i * 1000) / 60);
      near((at - before) * 6, 1, 0.0201);
      before = at;
    }
    near(clock.leadMs, from + LEAD_MARGIN_MS + Math.sign(to - from) * 20, 0.001);
  }
});
