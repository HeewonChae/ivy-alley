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
  }, new AbortController().signal);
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

// 구경하는 동안의 손가락. 좌우로 밀 때마다 누르던 손가락을 놓는다.
function spectating() {
  const heard: Record<string, (e: object) => void> = {};
  (globalThis as any).window = { addEventListener: (name: string, f: (e: object) => void) => (heard[name] = f) };
  const asked: Move[] = [];
  const letGo = listen({ contains: () => false } as any, (move) => {
    asked.push(move);
    if (move === 1 || move === 3) letGo();
    return false;
  }, new AbortController().signal);
  const pointer = (name: string, clientX: number, clientY: number) => heard[name]!({ pointerId: 1, target: "판", clientX, clientY, buttons: 1 });
  return { asked, letGo, pointer };
}

test("놓은 손가락은 뗐다 다시 누를 때까지 밀어도 받지 않는다", () => {
  const { asked, letGo, pointer } = spectating();
  pointer("pointerdown", 0, 0);
  letGo();
  pointer("pointermove", 60, 0);
  assert.deepEqual(asked, []);
  pointer("pointerup", 60, 0);
  pointer("pointerdown", 60, 0);
  pointer("pointermove", 0, 0);
  assert.deepEqual(asked, [3]);
});

test("길게 민 손가락 하나는 구경할 상대를 한 번만 바꾼다", () => {
  const { asked, pointer } = spectating();
  pointer("pointerdown", 0, 0);
  for (const x of [20, 40, 60, 80, 20]) pointer("pointermove", x, 0);
  assert.deepEqual(asked, [1]);
});

test("손가락 하나만 놓으면 그 손가락만 받지 않는다", () => {
  const heard: Record<string, (e: object) => void> = {};
  (globalThis as any).window = { addEventListener: (name: string, f: (e: object) => void) => (heard[name] = f) };
  const asked: Move[] = [];
  const letGo = listen({ contains: () => false } as any, (move) => {
    asked.push(move);
    return true;
  }, new AbortController().signal);
  for (const pointerId of [1, 2]) heard.pointerdown!({ pointerId, target: "판", clientX: 0, clientY: 0 });
  letGo(1);
  heard.pointermove!({ pointerId: 1, clientX: 60, clientY: 0, buttons: 1 });
  assert.deepEqual(asked, []);
  heard.pointermove!({ pointerId: 2, clientX: 0, clientY: 60, buttons: 1 });
  assert.deepEqual(asked, [2]);
});

test("방이 닫혀 멈춘 뒤에는 키와 손가락을 듣지 않고, 새 방에서 다시 들으면 한 번씩만 듣는다", () => {
  const window = ((globalThis as any).window = new EventTarget());
  const asked: string[] = [];
  const hear = (room: string) => {
    const over = new AbortController();
    listen({ contains: () => false } as any, (move) => !asked.push(`${room} ${move}`), over.signal);
    return over;
  };
  const press = () => {
    for (const [name, own] of [
      ["keydown", { code: "ArrowUp" }], ["pointerdown", { pointerId: 1, clientX: 0, clientY: 0 }], ["pointermove", { pointerId: 1, clientX: 60, clientY: 0, buttons: 1 }],
    ] as const) window.dispatchEvent(Object.assign(new Event(name), own));
  };
  hear("옛 방").abort();
  press();
  assert.deepEqual(asked, []);
  hear("새 방");
  press();
  assert.deepEqual(asked, ["새 방 0", "새 방 1"]);
});
