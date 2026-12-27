import assert from "node:assert/strict";
import test from "node:test";
import { bandHeight, jumpFilled, measure } from "../src/layout.ts";
import { JUMP_COOLDOWN_STEPS } from "../src/round.ts";
import { REGULAR, SMALL } from "../src/tuning.ts";

// DESIGN.md의 "Scale"과 "Tiers"의 표. 크기는 CSS px이고, 뒤는 U, 단, 알림의 수, short와 stack인가다.
const SIZES: [name: string, width: number, height: number, dpr: number, u: number, tier: object, notices: number, short: boolean, stack: boolean][] = [
  ["세로로 든 휴대폰", 390, 844, 3, 3, REGULAR, 2, false, true],
  ["너비 360u 아래의 휴대폰", 430, 932, 3, 4, SMALL, 2, false, true],
  ["DPR 2.625를 올린 1u", 412, 915, 2.625, 3, REGULAR, 2, false, true],
  ["가로로 든 휴대폰", 844, 390, 3, 3, REGULAR, 3, false, false],
  ["태블릿", 1024, 768, 2, 4, REGULAR, 3, false, false],
  ["세로로 든 태블릿", 820, 1180, 2, 5, SMALL, 2, false, true],
  ["PC", 1440, 900, 1, 3, REGULAR, 3, false, false],
  ["높이 270u 아래의 틀", 358, 269, 3, 3, SMALL, 2, true, true],
  ["1u가 1 CSS px보다 작아지지 않는 틀", 343, 257, 2, 2, SMALL, 2, true, true],
  ["DPR 1.25를 올린 1u", 420, 315, 1.25, 2, SMALL, 2, true, true],
  ["너비의 항이 잡는 창", 639, 900, 1, 1, REGULAR, 2, false, false],
  ["높이가 꼭 270u인 창", 960, 540, 1, 2, REGULAR, 3, false, false],
];

for (const [name, width, height, dpr, u, tier, notices, short, stack] of SIZES) {
  test(`배율과 단: ${name} ${width}×${height}(${dpr})`, () => {
    assert.deepEqual(measure(Math.round(width * dpr), Math.round(height * dpr), dpr), { u, ...tier, notices, short, stack });
  });
}

test("구경의 아래 띠의 높이는 DESIGN.md의 \"Spectate\"의 것이다", () => {
  const heights = (EDGE: number, short: boolean) => [false, true].flatMap((stack) => [false, true].map((guided) => bandHeight({ EDGE, short, stack }, guided)));
  assert.deepEqual(heights(8, false), [61, 61, 61, 118]);
  assert.deepEqual(heights(6, true), [30, 30, 30, 58]);
});

test("담 넘기는 넘은 걸음에 비어 있고, 달리는 동안 걸음의 사이에도 차오른다", () => {
  const steps = JUMP_COOLDOWN_STEPS - 1;
  assert.equal(jumpFilled({ cooldown: steps, rank: null }, 0), 0);
  assert.equal(jumpFilled({ cooldown: steps, rank: null }, 0.5), 0.5 / steps);
  assert.equal(jumpFilled({ cooldown: 1, rank: null }, 1), 1);
  assert.equal(jumpFilled({ cooldown: 0, rank: null }, 0), 1);
});

test("담 넘기는 이기거나 탈락한 뒤 그 자리에 멈춘다", () => {
  for (const rank of [1, 4]) assert.equal(jumpFilled({ cooldown: 40, rank }, 0.9), jumpFilled({ cooldown: 40, rank }, 0));
});
