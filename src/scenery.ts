// 지형지물과 꾸밈에 쓸 그림의 이름. 칸의 자리만으로 골라 판의 난수를 쓰지 않는다. 그래서 같은 판이면 모든 화면에서 같다.
import { randomFrom, type Round } from "./round.ts";
import type { Spot } from "./trails.ts";
import { DECOR_EVERY_CELLS, GRID_CELLS } from "./tuning.ts";

const NAMES = {
  tree: ["tree-1", "tree-2", "tree-3"],
  rock: ["rock-1", "rock-2"],
  village: ["thing-well", "thing-barrel", "thing-crate"],
};
const DECOR = ["decor-1", "decor-2", "decor-3", "decor-4", "decor-5", "decor-6"];

const randomAt = (cell: Spot) => randomFrom(cell.y * GRID_CELLS + cell.x);
const oneOf = (names: string[], random: (n: number) => number) => names[random(names.length)]!;

export function thingsDrawn(things: Round["things"]) {
  const named = things.map((thing) => ({ ...thing, name: oneOf(NAMES[thing.kind], randomAt(thing)) }));
  // 우물 위의 화분은 지붕에 심긴 것처럼 보인다.
  const crowds = (tree: Spot, { x, y, kind, name }: (typeof named)[number]) =>
    (kind === "tree" && Math.max(Math.abs(x - tree.x), Math.abs(y - tree.y)) === 1) || (name === "thing-well" && x === tree.x && y === tree.y + 1);
  return named.map((thing) => (thing.kind === "tree" && !named.some((other) => crowds(thing, other)) ? { ...thing, name: "tree-pot" } : thing));
}

export function decorDrawn(things: Round["things"]) {
  const decor: (Spot & { name: string })[] = [];
  for (let y = 0; y < GRID_CELLS; y++) {
    for (let x = 0; x < GRID_CELLS; x++) {
      const random = randomAt({ x, y });
      if (random(DECOR_EVERY_CELLS) === 0 && !things.some((thing) => thing.x === x && thing.y === y)) decor.push({ x, y, name: oneOf(DECOR, random) });
    }
  }
  return decor;
}
