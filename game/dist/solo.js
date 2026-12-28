import { SOLO_BEHIND_TICKS, TICKS_PER_SECOND } from "./tuning.js";
const TICK_MS = 1000 / TICKS_PER_SECOND;
export class SoloRoom {
    me = 0;
    host = 0;
    players = [{ seat: 0, login: "나", away: false }];
    states = {};
    shared = {};
    // 이벤트를 받을 사람이 없다.
    limits = { eventBytes: 0 };
    syncTick = 0;
    time;
    heard = {};
    tick = 0;
    // 박자 0의 때
    zeroAt;
    left = false;
    // 다음 박자에 돌려줄 공유 값과, 키마다 마지막으로 쓴 상태 값
    coming = [];
    desired = {};
    constructor(time = () => performance.now()) {
        this.time = time;
        this.zeroAt = time();
        this.wait();
    }
    set(key, value) {
        this.desired[key] = value;
        return { sent: true };
    }
    setShared(key, value) {
        this.coming.push([key, value]);
        return { sent: true };
    }
    send() {
        return { sent: false, reason: "solo" };
    }
    on(name, heard) {
        (this.heard[name] ??= []).push(heard);
    }
    // 그만둔다. 방이 닫힐 때와 같이 알리고, 그 뒤로는 아무것도 알리지 않는다.
    leave() {
        if (this.left)
            return;
        this.left = true;
        this.emit("close", "left");
    }
    wait() {
        setTimeout(() => this.catchUp(), this.zeroAt + (this.tick + 1) * TICK_MS - this.time());
    }
    // 지난 시간만큼 박자를 낸다. 타이머가 늦었으면 밀린 것을 한꺼번에 낸다.
    catchUp() {
        const now = this.time();
        const due = Math.floor((now - this.zeroAt) / TICK_MS);
        if (due - this.tick > SOLO_BEHIND_TICKS)
            this.skip(now);
        else
            while (this.tick < due)
                this.step();
        if (!this.left)
            this.wait();
    }
    step() {
        for (const [key, value] of this.coming.splice(0)) {
            this.shared[key] = value;
            this.emit("shared", key, value);
        }
        Object.assign((this.states[this.me] ??= {}), this.desired);
        this.tick++;
        this.emit("tick", this.tick);
    }
    // 밀린 박자를 버리고, 끊겼다 다시 붙은 방처럼 알린다.
    skip(now) {
        this.tick += SOLO_BEHIND_TICKS;
        this.zeroAt = now - this.tick * TICK_MS;
        this.syncTick = this.tick;
        this.emit("resync");
    }
    emit(name, ...values) {
        if (this.left && name !== "close")
            return;
        for (const heard of this.heard[name] ?? [])
            heard(...values);
    }
}
