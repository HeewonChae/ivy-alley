// 키보드와 터치를 다음에 할 움직임으로 바꾼다. 꺾기는 미리 받아 두고 칸마다 하나씩 쓴다.
import type { Dir, Move, Runner } from "./round.ts";
import { JUMP_PRESS_SECONDS, SWIPE_PX, TURNS_AHEAD } from "./tuning.ts";

const KEYS: Record<string, Move> = {
  ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3, Space: "jump",
};

export class Controls {
  private queue: Move[] = [];
  private runner: Runner;

  constructor(runner: Runner, jumpButton: HTMLElement) {
    this.runner = runner;
    window.addEventListener("keydown", (e) => {
      const move = KEYS[e.code];
      if (move === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) this.ask(move);
    });
    // 버튼 위에서 시작한 밀기는 꺾기다. 그래서 넘기는 밀지 않은 것을 안 뒤에 하고, 넘은 손가락의 밀기는 받지 않는다.
    const from = new Map<number, { x: number; y: number; jumpTimer?: number }>();
    const jump = (id: number) => {
      const press = from.get(id);
      if (press?.jumpTimer === undefined) return;
      clearTimeout(press.jumpTimer);
      from.delete(id);
      this.ask("jump");
    };
    window.addEventListener("pointerdown", (e) => {
      const press = { x: e.clientX, y: e.clientY };
      const onButton = jumpButton.contains(e.target as Node);
      from.set(e.pointerId, onButton ? { ...press, jumpTimer: setTimeout(() => jump(e.pointerId), JUMP_PRESS_SECONDS * 1000) } : press);
    });
    window.addEventListener("pointermove", (e) => {
      const start = from.get(e.pointerId);
      if (!start || e.buttons === 0) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
      clearTimeout(start.jumpTimer);
      // 다른 손가락이 먼저 누른 담 넘기가 있으면 누른 차례대로 넘기부터 한다.
      for (const id of from.keys()) if (id !== e.pointerId) jump(id);
      this.ask(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
      from.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    window.addEventListener("pointerup", (e) => {
      jump(e.pointerId);
      from.delete(e.pointerId);
    });
    window.addEventListener("pointercancel", (e) => {
      clearTimeout(from.get(e.pointerId)?.jumpTimer);
      from.delete(e.pointerId);
    });
  }

  follow(runner: Runner) {
    this.runner = runner;
    this.queue = [];
  }

  next(): Move {
    if (this.runner.airLeft > 0) return this.runner.dir;
    return this.queue.shift() ?? this.runner.dir;
  }

  private ask(move: Move) {
    if (move === "jump") {
      if (this.runner.jumps > 0 && this.runner.airLeft === 0 && !this.queue.includes("jump")) this.queue.push("jump");
      return;
    }
    if (!this.runner.departed) {
      this.runner.dir = move;
      return;
    }
    const turns = this.queue.filter((m): m is Dir => m !== "jump");
    const facing = turns[turns.length - 1] ?? this.runner.dir;
    if (move % 2 !== facing % 2 && turns.length < TURNS_AHEAD) this.queue.push(move);
  }
}
