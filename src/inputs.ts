// 내 조작을 걸음이 실린 입력으로 바꾸고, 굳은 판이 먹을 때까지 들고 있는다.
import type { Dir, Move, Runner } from "./round.ts";
import { JUMP_AIR_CELLS, TURNS_AHEAD } from "./tuning.ts";
import type { Input } from "./values.ts";

export class Inputs {
  // 출발할 쪽. 고르지 않았으면 null
  start: Dir | null = null;
  readonly kept: Input[] = [];
  // kept[0]의 번호
  first = 0;

  // steps는 굳은 판이 민 걸음의 수다. 받았으면 참이다.
  ask(move: Move, me: Runner, steps: number) {
    if (me.rank !== null) return false;
    if (move === "jump") {
      if (me.jumps === 0 || me.airLeft > 0 || this.kept.some((input) => input.move === "jump")) return false;
    } else if (steps === 0) {
      this.start = move;
      return true;
    } else {
      const turns = this.kept.map((input) => input.move).filter((m) => m !== "jump");
      const facing = turns[turns.length - 1] ?? me.dir;
      if (move % 2 === facing % 2 || turns.length >= TURNS_AHEAD) return false;
    }
    const last = this.kept[this.kept.length - 1];
    const afterLast = last ? last.step + (last.move === "jump" ? JUMP_AIR_CELLS : 1) : 0;
    this.kept.push({ step: Math.max(steps + 1 + me.airLeft, afterLast), move });
    return true;
  }

  // 굳은 판이 count개째까지 먹었다.
  drop(count: number) {
    this.kept.splice(0, count - this.first);
    this.first = count;
  }
}
