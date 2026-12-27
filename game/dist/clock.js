// 화면의 시계와 앞섬. 화면이 지금 몇 번째 박자를 그릴지 정한다. 그리는 데만 쓴다. 규칙은 멀티플레이 설계 2.3에 있다.
import { CLOCK_FOLLOWS_RATIO, CLOCK_SNAPS_MS, CLOCK_WAITS_TICKS, LEAD_MARGIN_DOWN_MS, LEAD_MARGIN_MAX_MS, LEAD_MARGIN_MS, LEAD_MARGIN_UP_MS, LEAD_MAX_MS, LEAD_SAMPLES, LEAD_SLEW_MS_PER_SECOND, TICKS_PER_SECOND, } from "./tuning.js";
const TICK_MS = 1000 / TICKS_PER_SECOND;
export class ScreenClock {
    leadMs = LEAD_MARGIN_MS;
    marginMs = LEAD_MARGIN_MS;
    // 박자 0의 때. 닿은 박자마다의 느린 평균이다.
    zeroAt = 0;
    ticksHeard = 0;
    // 몰려온 박자가 늦춘 시계를 되돌리는 중이다. 박자가 더 일찍 닿지 않을 때까지다.
    catchingUp = false;
    last = { tick: 0, zeroAt: 0 };
    roundTrips = [];
    // 보냄 번호마다 마지막으로 보낸 때
    sentAt = new Map();
    // 최근 왕복 가운데 가장 작은 것. 아직 재지 못했으면 null
    get roundTripMs() {
        return this.roundTrips.length > 0 ? Math.min(...this.roundTrips) : null;
    }
    hear(tick, now) {
        this.last = { tick, zeroAt: now - tick * TICK_MS };
        this.ticksHeard++;
        const gap = this.last.zeroAt - this.zeroAt;
        this.catchingUp = gap < (this.catchingUp ? 0 : -CLOCK_SNAPS_MS);
        this.zeroAt += gap * (this.catchingUp ? 1 : Math.max(1 / this.ticksHeard, CLOCK_FOLLOWS_RATIO));
    }
    sent(number, now) {
        this.sentAt.set(number, now);
    }
    // 내 값의 번호가 이 번호로 바뀌어 돌아온 박자
    returned(number, tick) {
        const sentAt = this.sentAt.get(number);
        if (sentAt === undefined)
            return;
        this.roundTrips.push(this.zeroAt + tick * TICK_MS - sentAt);
        if (this.roundTrips.length > LEAD_SAMPLES)
            this.roundTrips.shift();
    }
    ate(onTime) {
        this.marginMs = onTime
            ? Math.max(this.marginMs - LEAD_MARGIN_DOWN_MS, LEAD_MARGIN_MS)
            : Math.min(this.marginMs + LEAD_MARGIN_UP_MS, LEAD_MARGIN_MAX_MS);
    }
    // 달리는 동안에는 빠르기가 달라 보이지 않게 조금씩 옮긴다.
    moveLead(seconds, running) {
        if (this.roundTripMs === null)
            return;
        const gap = Math.min(this.roundTripMs + this.marginMs, LEAD_MAX_MS) - this.leadMs;
        const most = running ? LEAD_SLEW_MS_PER_SECOND * seconds : Infinity;
        this.leadMs += Math.min(Math.max(gap, -most), most);
    }
    // 가렸다 연 화면. 가린 동안에는 박자가 몰려와 평균과 왕복이 맞지 않는다.
    jump() {
        this.zeroAt = this.last.zeroAt;
        this.roundTrips = [];
    }
    // 받은 박자가 시계보다 밀린 만큼(박자)
    behind(now) {
        return (now - this.zeroAt) / TICK_MS - this.last.tick;
    }
    // 화면이 그릴 박자(실수)
    tickAt(now) {
        return Math.min((now - this.zeroAt) / TICK_MS, this.last.tick + CLOCK_WAITS_TICKS) + this.leadMs / TICK_MS;
    }
}
