import assert from "node:assert/strict";
import test from "node:test";
import { listen } from "../src/controls.ts";
import type { Move } from "../src/round.ts";

// 쿨타임이 돌아 담 넘기를 받지 않는 동안의 손가락. 물은 것을 차례대로 적는다.
function cooling(t: any) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const heard: Record<string, (e: object) => void> = {};
  (globalThis as any).window = { addEventListener: (name: string, f: (e: object) => void) => (heard[name] = f) };
  const asked: Move[] = [];
  listen({ contains: (target: unknown) => target === "버튼" } as any, (move) => {
    asked.push(move);
    return move !== "jump";
  });
  return {
    asked,
    down: (pointerId: number, target: string) => heard.pointerdown!({ pointerId, target, clientX: 0, clientY: 0 }),
    slide: (pointerId: number, clientX: number, clientY: number) => heard.pointermove!({ pointerId, clientX, clientY, buttons: 1 }),
  };
}

test("받지 않은 담 넘기를 누르고 있던 손가락을 밀면 꺾는다", (t: any) => {
  const { asked, down, slide } = cooling(t);
  down(1, "버튼");
  t.mock.timers.tick(300);
  slide(1, 60, 0);
  assert.deepEqual(asked, ["jump", 1]);
});

test("다른 손가락이 먼저 밀어 물은 담 넘기를 받지 않았으면, 버튼 위의 손가락도 밀어서 꺾는다", (t: any) => {
  const { asked, down, slide } = cooling(t);
  down(1, "버튼");
  down(2, "판");
  slide(2, 0, 60);
  slide(1, 60, 0);
  assert.deepEqual(asked, ["jump", 2, 1]);
});
