// 방을 흉내 낸다. 박자마다 그동안 닿은 것을 묶음 하나로 만들어 모든 창에 같은 차례로 준다.
import type { Player, RoomLike } from "../src/path.ts";
import { ROOM_KEY, writeRoom } from "../src/values.ts";

type Told =
  | { name: "join"; player: Player }
  | { name: "leave"; seat: number; host: number }
  | { name: "shared"; key: number; value: unknown };
export interface Bundle {
  tick: number;
  told: Told[];
  // 한 박자에 여러 번 덮이면 마지막 값만 남는다.
  states: Map<number, Uint8Array>;
}
interface Snapshot { host: number; players: readonly Player[]; states: RoomLike["states"]; shared: Record<number, unknown> }

type Heard = (...values: any[]) => void;

export class Window implements RoomLike {
  readonly me: number;
  readonly syncTick: number;
  readonly states: RoomLike["states"];
  readonly shared: Record<number, unknown>;
  host: number;
  players: readonly Player[];
  // 처음 받을 묶음에서, 들어오기 전에 일어난 알림의 수
  missed = 0;
  private readonly heard: Record<string, Heard[]> = {};
  private readonly room: FakeRoom | null;

  // room이 없으면 받은 묶음만 다시 듣는 창이다.
  constructor(me: number, syncTick: number, { host, players, states, shared }: Snapshot, room: FakeRoom | null) {
    this.me = me;
    this.syncTick = syncTick;
    this.host = host;
    this.players = players;
    this.states = { ...states };
    this.shared = { ...shared };
    this.room = room;
  }

  set(_key: number, value: Uint8Array) {
    this.room?.sent.push({ at: this.room.now + this.room.delay, seat: this.me, value });
    return { sent: true } as const;
  }

  setShared(key: number, value: Uint8Array): ReturnType<RoomLike["setShared"]> {
    this.room?.tell({ name: "shared", key, value });
    return { sent: true };
  }

  on(name: string, heard: Heard) {
    (this.heard[name] ??= []).push(heard);
  }

  receive({ tick, told, states }: Bundle) {
    for (const each of told.slice(this.missed)) this.hear(each);
    this.missed = 0;
    for (const [seat, value] of states) this.states[seat] = { 0: value };
    this.emit("tick", tick);
  }

  hear(told: Told) {
    if (told.name === "join") {
      this.players = [...this.players, told.player].sort((a, b) => a.seat - b.seat);
      this.emit("join", told.player);
    } else if (told.name === "leave") {
      this.players = this.players.filter((p) => p.seat !== told.seat);
      delete this.states[told.seat];
      this.emit("leave", told.seat);
      this.host = told.host;
    } else {
      this.shared[told.key] = told.value;
      this.emit("shared", told.key, told.value);
    }
  }

  private emit(name: string, ...values: unknown[]) {
    for (const heard of this.heard[name] ?? []) heard(...values);
  }
}

export class FakeRoom {
  readonly log: Bundle[] = [];
  readonly windows: Window[] = [];
  delay: number;
  sent: { at: number; seat: number; value: Uint8Array }[] = [];
  now = 0;
  private coming: Bundle = { tick: 0, told: [], states: new Map() };
  private readonly firstTick: number;
  // 방이 든 값. 새로 온 창이 이것을 받는다.
  private readonly held: Window;
  // 들어온 차례
  private joined: number[] = [];

  // 상태 값은 부른 때에서 delay박자 뒤의 묶음에 실린다.
  constructor(seats: number, { firstTick = 0, delay = 2, shared = { [ROOM_KEY]: writeRoom(20261227) } as Record<number, unknown> } = {}) {
    this.firstTick = firstTick;
    this.delay = delay;
    this.joined = Array.from({ length: seats }, (_, seat) => seat);
    this.held = new Window(-1, 0, { host: 0, players: this.joined.map((seat) => ({ seat, login: `player-${seat}` })), states: {}, shared }, null);
    for (const seat of this.joined) this.windows.push(new Window(seat, firstTick, this.held, this));
  }

  get tick() {
    return (this.firstTick + this.now) & 65535;
  }

  // 비어 있는 가장 작은 자리에 앉는다.
  enter(login: string) {
    let seat = 0;
    while (this.joined.includes(seat)) seat++;
    this.joined.push(seat);
    this.tell({ name: "join", player: { seat, login } });
    const window = new Window(seat, this.tick, this.held, this);
    window.missed = this.coming.told.length;
    this.windows.push(window);
    return window;
  }

  leave(seat: number) {
    this.joined = this.joined.filter((each) => each !== seat);
    this.sent = this.sent.filter((each) => each.seat !== seat);
    this.tell({ name: "leave", seat, host: this.joined[0]! });
  }

  tell(told: Told) {
    this.held.hear(told);
    this.coming.told.push(told);
  }

  // 묶음을 만들기만 한다. 언제 받을지는 부른 쪽이 정한다.
  close() {
    this.now++;
    const bundle = this.coming;
    bundle.tick = this.tick;
    while (this.sent[0] && this.sent[0].at <= this.now) {
      const { seat, value } = this.sent.shift()!;
      bundle.states.set(seat, value);
      this.held.states[seat] = { 0: value };
    }
    this.log.push(bundle);
    this.coming = { tick: 0, told: [], states: new Map() };
    return bundle;
  }
}
