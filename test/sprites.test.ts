import assert from "node:assert/strict";
import test from "node:test";
import { lookOf } from "../src/sprites.ts";
import { RUNNERS } from "../src/tuning.ts";

test("열 생김새의 캐릭터, 담, 지도의 색이 서로 모두 다르다", () => {
  const looks = Array.from({ length: RUNNERS }, (_, look) => lookOf(look));
  for (const part of ["character", "wall", "color"] as const) assert.equal(new Set(looks.map((look) => look[part])).size, RUNNERS, part);
});
