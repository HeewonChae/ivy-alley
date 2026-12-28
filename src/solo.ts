// 혼자 방. 방과 같은 모양으로 시계에서 박자를 만들고, 내가 쓴 값을 다음 박자에 돌려준다. 규칙은 멀티플레이 설계 3.1에 있다.
import type { States } from "./firm.ts";
import type { Player, RoomLike } from "./path.ts";
import { SOLO_BEHIND_TICKS, TICKS_PER_SECOND } from "./tuning.ts";

const TICK_MS = 1000 / TICKS_PER_SECOND;

export class SoloRoom implements RoomLike {
  readonly me = 0;
  readonly host = 0;
  readonly players: readonly Player[] = [{ seat: 0, login: "나", away: false }];
  readonly states: States = {};
  readonly shared: Record<number, unknown> = {};
  // 이벤트를 받을 사람이 없다.
  readonly limits = { eventBytes: 0 };
  syncTick = 0;
  private readonly time: () => number;
  private readonly heard: Record<string, ((...values: any[]) => void)[]> = {};
  private tick = 0;
  // 박자 0의 때
  private zeroAt: number;
  private timer = 0;
  private left = false;
  // 다음 박자에 돌려줄 공유 값과, 키마다 마지막으로 쓴 상태 값
  private readonly coming: [key: number, value: Uint8Array][] = [];
  private readonly desired: Record<number, Uint8Array> = {};

  constructor(time = () => performance.now()) {
    this.time = time;
    this.zeroAt = time();
    this.wait();
  }

  set(key: number, value: Uint8Array): ReturnType<RoomLike["set"]> {
    this.desired[key] = value;
    return { sent: true };
  }

  setShared(key: number, value: Uint8Array): ReturnType<RoomLike["setShared"]> {
    this.coming.push([key, value]);
    return { sent: true };
  }

  send(): ReturnType<RoomLike["send"]> {
    return { sent: false, reason: "solo" };
  }

  on(name: string, heard: (...values: any[]) => void) {
    (this.heard[name] ??= []).push(heard);
  }

  // 그만둔다. 방이 닫힐 때와 같이 알린다.
  leave() {
    if (this.left) return;
    this.left = true;
    clearTimeout(this.timer);
    this.emit("close", "left");
  }

  private wait() {
    this.timer = setTimeout(() => this.catchUp(), this.zeroAt + (this.tick + 1) * TICK_MS - this.time());
  }

  // 지난 시간만큼 박자를 낸다. 타이머가 늦었으면 밀린 것을 한꺼번에 낸다.
  private catchUp() {
    const now = this.time();
    const due = Math.floor((now - this.zeroAt) / TICK_MS);
    if (due - this.tick > SOLO_BEHIND_TICKS) this.skip(now);
    else while (!this.left && this.tick < due) this.step();
    if (!this.left) this.wait();
  }

  private step() {
    for (const [key, value] of this.coming.splice(0)) {
      this.shared[key] = value;
      this.emit("shared", key, value);
    }
    Object.assign((this.states[this.me] ??= {}), this.desired);
    this.tick++;
    this.emit("tick", this.tick);
  }

  // 밀린 박자를 버리고, 끊겼다 다시 붙은 방처럼 알린다.
  private skip(now: number) {
    this.tick += SOLO_BEHIND_TICKS;
    this.zeroAt = now - this.tick * TICK_MS;
    this.syncTick = this.tick;
    this.emit("resync");
  }

  private emit(name: string, ...values: unknown[]) {
    for (const heard of this.heard[name] ?? []) heard(...values);
  }
}
