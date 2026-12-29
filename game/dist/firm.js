// 굳은 판. 받은 박자까지만 민 판이라 모든 화면에서 같다. 규칙은 멀티플레이 설계 2.2, 2.4, 2.7에 있다.
import { randomFrom, Round, shuffled } from "./round.js";
import { AI_NAMES, CELLS_PER_SECOND, COUNTDOWN_SECONDS, RUNNERS, TICKS_PER_SECOND } from "./tuning.js";
import { readState, roundByteOf, STATE_KEY } from "./values.js";
export const COUNTDOWN_TICKS = COUNTDOWN_SECONDS * TICKS_PER_SECOND;
function seedOf(roomSeed, number) {
    const mixed = Math.imul(roomSeed ^ number, 0x9e3779b1);
    return (mixed ^ (mixed >>> 15)) >>> 0;
}
// AI_ORDER의 자리마다 그 판의 이름
export function aiNamesOf(roomSeed, number) {
    return shuffled(AI_NAMES.length, randomFrom(seedOf(roomSeed, number))).map((i) => AI_NAMES[i]);
}
// 판의 차례마다 생김새 번호. 사람은 제 자리의 것을, AI는 남은 것을 차례로 쓴다(멀티플레이 설계 3.3).
export function looksOf(roomSeed, seats) {
    const looks = shuffled(RUNNERS, randomFrom(roomSeed));
    const people = [...seats].sort((a, b) => a - b);
    return [...people.map((seat) => looks[seat]), ...looks.filter((_, seat) => !people.includes(seat))];
}
// 이 걸음에 먹을 입력을 자리마다 하나씩 고른다. next는 그 자리가 다음에 먹을 것이고, 먹으면 ate로 알린다.
export function movesAt(round, step, next, ate) {
    const moves = [];
    for (const { seat, rank, airLeft, dir } of round.runners) {
        if (seat === null || rank !== null || airLeft > 0)
            continue;
        const input = next(seat);
        if (!input || input.step > step)
            continue;
        ate(seat);
        if (input.move === "jump" || input.move % 2 !== dir % 2)
            moves[seat] = input.move;
    }
    return moves;
}
// 기록에서 그 걸음까지 나간 사람의 자리 번호
export const goneBy = ({ gone }, step) => gone.filter((each) => each.step <= step).map(({ seat }) => seat);
export class FirmRound {
    round;
    // 민 걸음의 수
    steps = 0;
    ticks = 0;
    roundByte;
    // 자리마다 출발한 쪽과 먹은 입력. 입력의 걸음은 먹은 걸음이다.
    taken = {};
    constructor(header, seats, roomSeed) {
        this.round = new Round(seedOf(roomSeed, header.number), seats, !header.friendsOnly);
        this.roundByte = roundByteOf(header.number);
        const looks = looksOf(roomSeed, seats);
        for (const r of this.round.runners)
            r.look = looks[r.id];
        for (const { seat, dir } of this.round.runners)
            if (seat !== null)
                this.taken[seat] = { start: dir, eaten: [] };
    }
    eatenBy(seat) {
        return this.taken[seat].eaten.length;
    }
    // 한 박자. gone은 판이 열린 뒤 지금까지 나간 사람의 자리 번호다.
    tick(states, gone) {
        if (this.round.ended)
            return;
        this.ticks++;
        if (this.steps === 0)
            this.turnAtStart(states);
        if (this.due <= this.steps)
            return;
        const waiting = this.waiting(states);
        this.step((seat) => waiting[seat][0], gone);
    }
    // 새로 만든 굳은 판을 기록의 자른 박자까지 민다. passed는 걸음마다 부른다.
    replay(record, passed) {
        const { runners } = this.round;
        const written = {};
        for (const { seat, start, eaten } of record.row) {
            written[seat] = eaten;
            runners.find((r) => r.seat === seat).dir = start;
        }
        const { heir } = record;
        if (heir)
            Object.assign(runners.find((r) => r.seat === heir.seat), { carried: heir.carried, streak: heir.streak });
        this.ticks = record.cutAt - record.openedAt;
        while (this.steps < this.due && !this.round.ended) {
            this.step((seat) => written[seat][this.eatenBy(seat)], goneBy(record, this.steps + 1));
            passed();
        }
    }
    // 지금 박자까지 갔어야 할 걸음
    get due() {
        return Math.floor(((this.ticks - COUNTDOWN_TICKS) * CELLS_PER_SECOND) / TICKS_PER_SECOND);
    }
    step(next, gone) {
        this.steps++;
        const moves = movesAt(this.round, this.steps, next, (seat) => this.taken[seat].eaten.push({ step: this.steps, move: next(seat).move }));
        this.round.step(moves, gone);
    }
    // 자리마다 닿았지만 아직 먹지 않은 입력
    waiting(states) {
        const waiting = {};
        for (const { seat } of this.round.runners) {
            if (seat === null)
                continue;
            const state = this.stateOf(states, seat);
            waiting[seat] = state ? state.inputs.slice((this.eatenBy(seat) - state.first) & 255) : [];
        }
        return waiting;
    }
    turnAtStart(states) {
        for (const r of this.round.runners)
            if (r.seat !== null)
                this.taken[r.seat].start = r.dir = this.stateOf(states, r.seat)?.start ?? r.dir;
    }
    stateOf(states, seat) {
        const state = readState(states[seat]?.[STATE_KEY]);
        return state?.roundByte === this.roundByte ? state : null;
    }
}
