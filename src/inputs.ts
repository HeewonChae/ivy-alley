// 내 조작을 걸음이 실린 입력으로 바꾸고, 굳은 판이 먹을 때까지 들고 있는다.
import type { Dir, Move, Runner } from "./round.ts";
import { JUMP_AIR_CELLS, TURNS_AHEAD } from "./tuning.ts";
import { INPUTS_KEPT, type Input } from "./values.ts";

export class Inputs {
  // 출발할 쪽. 고르지 않았으면 null
  start: Dir | null = null;
  readonly kept: Input[] = [];
  // kept[0]의 번호
  first = 0;
  // kept 가운데 앞선 판도 아직 먹지 않은 것
  waiting: Input[] = [];

  // me와 steps는 앞선 판의 나와 그 걸음이다. 받았으면 참이다.
  ask(move: Move, me: Runner, steps: number) {
    if (me.rank !== null || this.kept.length === INPUTS_KEPT) return false;
    const last = this.kept[this.kept.length - 1];
    const afterLast = last ? last.step + (last.move === "jump" ? JUMP_AIR_CELLS : 1) : 0;
    const step = Math.max(steps + 1 + me.airLeft, afterLast);
    if (move === "jump") {
      // 누른 때가 아니라 먹을 걸음에 쿨타임이 끝나 있으면 받는다.
      if (me.cooldown > step - steps - 1 || this.waiting.some((input) => input.move === "jump")) return false;
    } else if (steps === 0) {
      this.start = move;
      return true;
    } else {
      const turns = this.waiting.map((input) => input.move).filter((m) => m !== "jump");
      const facing = turns[turns.length - 1] ?? me.dir;
      if (move % 2 === facing % 2 || turns.length >= TURNS_AHEAD) return false;
    }
    const input = { step, move };
    this.kept.push(input);
    this.waiting.push(input);
    return true;
  }

  // 굳은 판이 count개째까지 먹었다.
  drop(count: number) {
    this.kept.splice(0, count - this.first);
    this.first = count;
  }
}
