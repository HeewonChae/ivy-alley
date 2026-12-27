import assert from "node:assert/strict";
import test from "node:test";
import { Round } from "../src/round.ts";
import { Trails } from "../src/trails.ts";
import { RUNNERS } from "../src/tuning.ts";

const EVERYONE = Array.from({ length: RUNNERS }, (_, id) => id);
const WINNER = 4;

test("떠 있는 채로 1등이 되면 그 칸에 내려앉아 멈춘다", () => {
  const round = new Round(1, EVERYONE);
  const trails = new Trails(round, 0);
  round.step(EVERYONE.map(() => "jump"), []);
  trails.settle(round);
  assert.equal(trails.place(WINNER, 1.999).up > 0.99, true);
  round.step([], EVERYONE.filter((id) => id !== WINNER));
  const { rank, inAir, x, y } = round.runners[WINNER]!;
  assert.deepEqual([rank, inAir], [1, true]);
  trails.settle(round);
  assert.equal(trails.rests(WINNER, 2.5), false);
  assert.deepEqual([trails.rests(WINNER, 3), trails.place(WINNER, 3)], [true, { x, y, up: 0 }]);
});

test("앞질러 그린 만큼 되돌아온 뒤에 멈춘 것으로 친다", () => {
  const round = new Round(1, EVERYONE);
  const trails = new Trails(round, 0);
  const running = round.copy();
  for (let i = 0; i < 2; i++) {
    running.step([], []);
    trails.extend(running);
  }
  trails.correct(2.5, false);
  round.step([], EVERYONE.filter((id) => id !== WINNER));
  trails.settle(round);
  trails.correct(2.5, false);
  assert.deepEqual([3.4, 3.5].map((at) => trails.rests(WINNER, at)), [false, true]);
});
