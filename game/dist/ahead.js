// 앞선 판. 굳은 판의 사본을 화면의 걸음까지 미리 민다. 그리는 데만 쓰고 판정에 닿지 않는다(멀티플레이 설계 2.3).
import { movesAt } from "./firm.js";
// passed는 걸음마다 그 걸음을 간 판을 받는다.
export function aheadOf(firm, upToStep, { starts, inputs }, passed) {
    const round = firm.round.copy();
    if (firm.steps === 0)
        for (const r of round.runners)
            if (r.seat !== null)
                r.dir = starts[r.seat] ?? r.dir;
    for (let step = firm.steps + 1; step <= upToStep && !round.ended; step++) {
        round.step(movesAt(round, step, (seat) => inputs[seat]?.[0], (seat) => inputs[seat].shift()), []);
        passed(round);
    }
    return round;
}
