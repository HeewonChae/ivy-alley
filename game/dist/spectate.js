import { fallen } from "./trails.js";
import { SPECTATE_AFTER_SECONDS } from "./tuning.js";
export class Spectator {
    // 따라가는 쪽(판의 차례). 내가 탈락해 옮기기 전에는 나다.
    target;
    // 따라가던 쪽이 탈락한 자리에 멈춰 있던 시간
    heldSeconds = 0;
    constructor(me) {
        this.target = me;
    }
    // 그리는 프레임마다 부른다.
    look(round, seconds) {
        const followed = round.runners[this.target];
        if (!fallen(followed))
            return;
        this.heldSeconds += seconds;
        if (this.heldSeconds < SPECTATE_AFTER_SECONDS)
            return;
        const owner = followed.crashedInto === null ? undefined : round.runners[followed.crashedInto];
        this.follow(owner && !fallen(owner) ? owner : leaderOf(round));
    }
    // 판의 차례에서 다음(1)이나 앞(-1)의 살아 있는 쪽으로 바꾼다.
    turn(round, by) {
        const { runners } = round;
        for (let i = 1; i < runners.length; i++) {
            const next = runners[(this.target + by * i + runners.length) % runners.length];
            if (!fallen(next))
                return this.follow(next);
        }
    }
    // 마지막까지 남은 쪽이 함께 탈락했으면 옮길 데가 없어 그 자리에 머문다.
    follow(runner) {
        if (!runner)
            return;
        this.target = runner.id;
        this.heldSeconds = 0;
    }
}
// 살아 있는 쪽 가운데 점수가 가장 높은 쪽. 같으면 차례가 앞인 쪽이다.
function leaderOf({ runners }) {
    let leader;
    for (const r of runners)
        if (!fallen(r) && (!leader || r.score > leader.score))
            leader = r;
    return leader;
}
