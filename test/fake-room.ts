// 방을 흉내 낸다. 박자마다 그동안 닿은 것을 묶음 하나로 만들어 모든 창에 같은 차례로 준다.
import type { RoomLike } from "../src/path.ts";

export interface Bundle {
  tick: number;
  left: number[];
  shared: [key: number, value: Uint8Array][];
  // 한 박자에 여러 번 덮이면 마지막 값만 남는다.
  states: Map<number, Uint8Array>;
}

type Heard = (...values: any[]) => void;

export class Window implements RoomLike {
  readonly me: number;
  readonly host = 0;
  readonly syncTick: number;
  readonly states: RoomLike["states"] = {};
  readonly shared: Record<number, unknown>;
  players: { seat: number }[];
  private readonly heard: Record<string, Heard[]> = {};
  private readonly room: FakeRoom | null;

  // room이 없으면 받은 묶음만 다시 듣는 창이다.
  constructor(me: number, syncTick: number, seats: number[], shared: Record<number, unknown>, room: FakeRoom | null) {
    this.me = me;
    this.syncTick = syncTick;
    this.players = seats.map((seat) => ({ seat }));
    this.shared = { ...shared };
    this.room = room;
  }

  set(_key: number, value: Uint8Array) {
    this.room?.sent.push({ at: this.room.now + this.room.delay, seat: this.me, value });
    return { sent: true } as const;
  }

  setShared(key: number, value: Uint8Array) {
    this.room?.coming.shared.push([key, value]);
    return { sent: true } as const;
  }

  on(name: string, heard: Heard) {
    (this.heard[name] ??= []).push(heard);
  }

  receive({ tick, left, shared, states }: Bundle) {
    for (const seat of left) {
      this.players = this.players.filter((p) => p.seat !== seat);
      delete this.states[seat];
      this.tell("leave", seat);
    }
    for (const [key, value] of shared) this.tell("shared", key, (this.shared[key] = value));
    for (const [seat, value] of states) this.states[seat] = { 0: value };
    this.tell("tick", tick);
  }

  private tell(name: string, ...values: unknown[]) {
    for (const heard of this.heard[name] ?? []) heard(...values);
  }
}

export class FakeRoom {
  readonly log: Bundle[] = [];
  readonly windows: Window[] = [];
  readonly delay: number;
  readonly sent: { at: number; seat: number; value: Uint8Array }[] = [];
  now = 0;
  coming: Bundle;
  private readonly firstTick: number;

  // 상태 값은 부른 때에서 delay박자 뒤의 묶음에 실린다.
  constructor(seats: number, { firstTick = 0, delay = 2 } = {}) {
    this.firstTick = firstTick;
    this.delay = delay;
    this.coming = this.empty();
    const all = Array.from({ length: seats }, (_, seat) => seat);
    for (const seat of all) this.windows.push(new Window(seat, firstTick, all, {}, this));
  }

  leave(seat: number) {
    this.coming.left.push(seat);
  }

  // 묶음을 만들기만 한다. 언제 받을지는 부른 쪽이 정한다.
  close() {
    this.now++;
    const bundle = this.coming;
    bundle.tick = (this.firstTick + this.now) & 65535;
    while (this.sent[0] && this.sent[0].at <= this.now) {
      const { seat, value } = this.sent.shift()!;
      bundle.states.set(seat, value);
    }
    this.log.push(bundle);
    this.coming = this.empty();
    return bundle;
  }

  private empty(): Bundle {
    return { tick: 0, left: [], shared: [], states: new Map() };
  }
}
