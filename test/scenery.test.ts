import assert from "node:assert/strict";
import test from "node:test";
import { Round } from "../src/round.ts";
import { decorDrawn, thingsDrawn } from "../src/scenery.ts";
import { DECOR_EVERY_CELLS, GRID_CELLS } from "../src/tuning.ts";

const rounds = Array.from({ length: 300 }, (_, seed) => new Round(seed * 7919, [0]).things);
const drawn = rounds.map(thingsDrawn);

function count(names: string[]) {
  const counts: Record<string, number> = {};
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}
// 저마다 고른 몫에서 10% 안이다.
function even(names: string[], expected: string[]) {
  const counts = count(names);
  assert.deepEqual(Object.keys(counts).sort(), expected);
  for (const name of expected) assert.ok(Math.abs((counts[name]! * expected.length) / names.length - 1) < 0.1, JSON.stringify(counts));
}

test("화분은 둘레 여덟 칸에 나무가 없고 바로 아래 칸이 우물이 아닌 나무 모두에만 선다", () => {
  let pots = 0;
  let aboveWell = 0;
  for (const things of drawn) {
    const at = new Map(things.map((thing) => [`${thing.x},${thing.y}`, thing]));
    for (const { x, y, kind, name } of things) {
      if (kind !== "tree") continue;
      const around = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => (dx || dy ? at.get(`${x + dx},${y + dy}`) : undefined)));
      const alone = !around.some((near) => near?.kind === "tree");
      const well = at.get(`${x},${y + 1}`)?.name === "thing-well";
      assert.equal(name === "tree-pot", alone && !well, `${x},${y} ${name}`);
      if (alone && well) aboveWell++;
      if (name === "tree-pot") pots++;
    }
  }
  assert.ok(pots > 0 && aboveWell > 0, `화분 ${pots}, 우물 위의 홀로 선 나무 ${aboveWell}`);
});

test("나무 셋, 바위 둘, 마을 물건 셋이 고르게 나온다", () => {
  const names = (kind: string) => drawn.flatMap((things) => things.filter((thing) => thing.kind === kind && thing.name !== "tree-pot").map(({ name }) => name));
  even(names("tree"), ["tree-1", "tree-2", "tree-3"]);
  even(names("rock"), ["rock-1", "rock-2"]);
  even(names("village"), ["thing-barrel", "thing-crate", "thing-well"]);
});

test("꾸밈은 빈칸에만, 정한 만큼 흩어지고 여섯이 모두 나온다", () => {
  for (const things of rounds) {
    const decor = decorDrawn(things);
    assert.ok(!decor.some(({ x, y }) => things.some((thing) => thing.x === x && thing.y === y)));
    const share = (decor.length * DECOR_EVERY_CELLS) / (GRID_CELLS ** 2 - things.length);
    assert.ok(share > 0.8 && share < 1.2, String(share));
    assert.equal(new Set(decor.map(({ name }) => name)).size, 6);
  }
});
