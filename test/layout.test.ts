import assert from "node:assert/strict";
import test from "node:test";
import { measure } from "../src/layout.ts";
import { REGULAR, SMALL } from "../src/tuning.ts";

// DESIGN.md의 "Scale"과 "Tiers"의 표. 크기는 CSS px이고, 뒤는 U, 단, 알림의 수다.
const SIZES: [name: string, width: number, height: number, dpr: number, u: number, tier: object, notices: number][] = [
  ["세로로 든 휴대폰", 390, 844, 3, 3, REGULAR, 2],
  ["너비 360u 아래의 휴대폰", 430, 932, 3, 4, SMALL, 2],
  ["DPR 2.625를 올린 1u", 412, 915, 2.625, 3, REGULAR, 2],
  ["가로로 든 휴대폰", 844, 390, 3, 3, REGULAR, 3],
  ["태블릿", 1024, 768, 2, 4, REGULAR, 3],
  ["세로로 든 태블릿", 820, 1180, 2, 5, SMALL, 2],
  ["PC", 1440, 900, 1, 3, REGULAR, 3],
  ["높이 270u 아래의 틀", 358, 269, 3, 3, SMALL, 2],
  ["1u가 1 CSS px보다 작아지지 않는 틀", 343, 257, 2, 2, SMALL, 2],
  ["DPR 1.25를 올린 1u", 420, 315, 1.25, 2, SMALL, 2],
  ["너비의 항이 잡는 창", 639, 900, 1, 1, REGULAR, 2],
  ["높이가 꼭 270u인 창", 960, 540, 1, 2, REGULAR, 3],
];

for (const [name, width, height, dpr, u, tier, notices] of SIZES) {
  test(`배율과 단: ${name} ${width}×${height}(${dpr})`, () => {
    assert.deepEqual(measure(Math.round(width * dpr), Math.round(height * dpr), dpr), { u, ...tier, notices });
  });
}
