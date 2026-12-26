// 앞선 판. 굳은 판의 사본을 화면의 걸음까지 미리 민다. 그리는 데만 쓰고 판정에 닿지 않는다(멀티플레이 설계 2.3).
import { movesAt, type FirmRound } from "./firm.ts";
import type { Dir, Round } from "./round.ts";
import type { Input } from "./values.ts";

export interface Pending {
  // 고른 출발할 쪽. 고르지 않은 자리는 없다.
  starts: Record<number, Dir>;
  // 굳은 판이 아직 먹지 않은 입력. 앞선 판이 먹은 것은 여기서 빠진다.
  inputs: Record<number, Input[]>;
}

// passed는 걸음마다 그 걸음을 간 판을 받는다.
export function aheadOf(firm: FirmRound, upToStep: number, { starts, inputs }: Pending, passed: (round: Round) => void) {
  const round = firm.round.copy();
  if (firm.steps === 0) for (const r of round.runners) if (r.seat !== null) r.dir = starts[r.seat] ?? r.dir;
  for (let step = firm.steps + 1; step <= upToStep && !round.ended; step++) {
    round.step(movesAt(round, step, (seat) => inputs[seat]?.[0], (seat) => inputs[seat]!.shift()), []);
    passed(round);
  }
  return round;
}
