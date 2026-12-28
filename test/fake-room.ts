// 방을 흉내 낸다. 박자마다 그동안 닿은 것을 묶음 하나로 만들어 모든 창에 같은 차례로 준다.
import type { Player, RoomLike } from "../src/path.ts";
import { ROOM_KEY, writeRoom } from "../src/values.ts";

// host는 이 알림 뒤의 방장이다. 바뀌면 방이 바로 이어서 알린다.
type Told =
  | { name: "join"; player: Player; host: number | null }
  | { name: "leave" | "away" | "back"; seat: number; host: number | null }
  | { name: "shared"; key: number; value: unknown }
  | { name: "event"; value: Uint8Array; sender: number };
export interface Bundle {
  tick: number;
  told: Told[];
  // 한 박자에 여러 번 덮이면 마지막 값만 남는다.
  states: Map<number, Uint8Array>;
}
interface Snapshot { host: number | null; players: readonly Player[]; states: RoomLike["states"]; shared: Record<number, unknown> }

type Heard = (...values: any[]) => void;

// 이벤트와 공유 값이 함께 쓰는 한도
const BURST = 10;
const PER_TICK = 0.8;
// 아무도 보내지도 들어오지도 않고 이만큼 지나면 방이 닫힌다.
const IDLE_TICKS = 1200;

const copyOf = (states: RoomLike["states"]): RoomLike["states"] => Object.fromEntries(Object.entries(states).map(([seat, values]) => [seat, { ...values }]));

export class Window implements RoomLike {
  readonly me: number;
  syncTick: number;
  states: RoomLike["states"];
  shared: Record<number, unknown>;
  host: number | null;
  players: readonly Player[];
  // 처음 받을 묶음에서, 들어오기 전에 일어난 알림의 수
  missed = 0;
  phase: "open" | "offline" | "closed" = "open";
  readonly limits: RoomLike["limits"];
  // 지금 더 보낼 수 있는 수와 그것을 센 박자
  private left = BURST;
  private leftAt: number;
  // 마지막으로 쓴 상태 값. 끊긴 동안 쓴 것은 다시 붙은 뒤에 나간다.
  private desired: Uint8Array | null = null;
  private readonly heard: Record<string, Heard[]> = {};
  private readonly room: FakeRoom | null;

  // room이 없으면 받은 묶음만 다시 듣는 창이다.
  constructor(me: number, syncTick: number, { host, players, states, shared }: Snapshot, room: FakeRoom | null) {
    this.me = me;
    this.syncTick = syncTick;
    this.host = host;
    this.players = players;
    this.states = copyOf(states);
    this.shared = { ...shared };
    this.room = room;
    this.limits = { eventBytes: room?.eventBytes ?? 128 };
    this.leftAt = room?.now ?? 0;
  }

  set(_key: number, value: Uint8Array): ReturnType<RoomLike["set"]> {
    if (this.phase === "closed") return { sent: false, reason: "closed" };
    this.desired = value;
    if (this.phase === "open") this.room?.sent.push({ at: this.room.now + this.room.delay, seat: this.me, value });
    return { sent: true };
  }

  setShared(key: number, value: Uint8Array): ReturnType<RoomLike["setShared"]> {
    const refused = this.refusal();
    if (refused) return { sent: false, reason: refused };
    this.room?.tell({ name: "shared", key, value });
    return { sent: true };
  }

  // 값의 머리 1바이트까지 센다.
  send(value: Uint8Array): ReturnType<RoomLike["send"]> {
    const refused = value.length + 1 > this.limits.eventBytes ? "too_large" : this.refusal();
    if (refused) return { sent: false, reason: refused };
    this.room?.events.push({ at: this.room.now + this.room.delay, seat: this.me, value });
    return { sent: true };
  }

  private refusal() {
    if (this.phase !== "open") return this.phase;
    const now = this.room?.now ?? 0;
    this.left = Math.min(this.left + (now - this.leftAt) * PER_TICK, BURST);
    this.leftAt = now;
    if (this.left < 1) return "rate_limited";
    this.left--;
    return null;
  }

  on(name: string, heard: Heard) {
    (this.heard[name] ??= []).push(heard);
  }

  // 내 연결이 끊긴다. 명단의 내 줄을 바꾼 뒤에 알린다.
  drop() {
    this.phase = "offline";
    this.players = this.players.map((p) => (p.seat === this.me ? { ...p, away: true } : p));
    this.emit("away", this.me);
  }

  // 다시 붙는다. 방이 든 값으로 모두 갈아 끼운 뒤에 알리고, 끊긴 동안 쓴 상태 값은 그 뒤에 보낸다.
  rejoin(syncTick: number, { host, players, states, shared }: Snapshot, missed: number) {
    Object.assign(this, { phase: "open", syncTick, host, players, states: copyOf(states), shared: { ...shared }, missed, left: BURST });
    const { desired } = this;
    this.emit("back", this.me);
    this.emit("resync");
    if (desired && desired === this.desired) this.set(0, desired);
  }

  close(reason: string) {
    this.phase = "closed";
    this.emit("close", reason);
  }

  receive({ tick, told, states }: Bundle) {
    if (this.phase !== "open") return;
    for (const each of told.slice(this.missed)) this.hear(each);
    this.missed = 0;
    // 방의 스크립트처럼 자리마다의 객체를 그 자리에서 바꾼다.
    for (const [seat, value] of states) (this.states[seat] ??= {})[0] = value;
    this.emit("tick", tick);
  }

  hear(told: Told) {
    if (told.name === "join") {
      this.players = [...this.players, told.player].sort((a, b) => a.seat - b.seat);
      this.emit("join", told.player);
      this.host = told.host;
    } else if (told.name === "leave") {
      this.players = this.players.filter((p) => p.seat !== told.seat);
      delete this.states[told.seat];
      this.emit("leave", told.seat);
      this.host = told.host;
    } else if (told.name === "event") {
      this.emit("event", told.value, told.sender);
    } else if (told.name !== "shared") {
      this.players = this.players.map((p) => (p.seat === told.seat ? { ...p, away: told.name === "away" } : p));
      this.emit(told.name, told.seat);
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
  readonly eventBytes: number;
  sent: { at: number; seat: number; value: Uint8Array }[] = [];
  events: { at: number; seat: number; value: Uint8Array }[] = [];
  now = 0;
  private coming: Bundle = { tick: 0, told: [], states: new Map() };
  private readonly firstTick: number;
  // 마지막으로 누가 보내거나 들어오거나 돌아온 때
  private heardAt = 0;
  // 방이 든 값. 새로 온 창이 이것을 받는다.
  private readonly held: Window;
  // 들어온 차례
  private joined: number[] = [];

  // 상태 값과 이벤트는 부른 때에서 delay박자 뒤의 묶음에 실린다.
  constructor(seats: number, { firstTick = 0, delay = 2, eventBytes = 128, shared = { [ROOM_KEY]: writeRoom(20261227) } as Record<number, unknown> } = {}) {
    this.firstTick = firstTick;
    this.delay = delay;
    this.eventBytes = eventBytes;
    this.joined = Array.from({ length: seats }, (_, seat) => seat);
    this.held = new Window(-1, 0, { host: 0, players: this.joined.map((seat) => ({ seat, login: `player-${seat}`, away: false })), states: {}, shared }, null);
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
    this.tell({ name: "join", player: { seat, login, away: false }, host: this.held.host ?? seat });
    return this.show(seat);
  }

  leave(seat: number) {
    this.joined = this.joined.filter((each) => each !== seat);
    this.lose(seat);
    this.tell({ name: "leave", seat, host: this.hostWithout(seat) });
  }

  // 방이 그 사람의 연결이 끊긴 것을 안다.
  away(seat: number) {
    this.lose(seat);
    this.tell({ name: "away", seat, host: this.hostWithout(seat) });
  }

  // 끊긴 창이 다시 붙는다. 방이 끊긴 것을 아직 몰랐으면 남에게는 아무것도 알리지 않는다.
  rejoin(window: Window) {
    this.comeBack(window.me);
    window.rejoin(this.tick, this.held, this.coming.told.length);
  }

  // 나감 없이 죽은 페이지의 사람이 새 페이지로 같은 자리에 온다.
  revisit(seat: number) {
    this.comeBack(seat);
    return this.show(seat);
  }

  private show(seat: number) {
    const window = new Window(seat, this.tick, this.held, this);
    window.missed = this.coming.told.length;
    this.windows.push(window);
    return window;
  }

  private comeBack(seat: number) {
    this.heardAt = this.now;
    this.lose(seat);
    if (this.held.players.some((p) => p.seat === seat && p.away)) this.tell({ name: "back", seat, host: this.held.host ?? seat });
  }

  // 그 연결로 오던 것은 버려진다.
  private lose(seat: number) {
    this.sent = this.sent.filter((each) => each.seat !== seat);
    this.events = this.events.filter((each) => each.seat !== seat);
  }

  // 방장이 나가거나 끊기면 붙어 있는 사람 가운데 가장 먼저 들어온 사람이 잇는다.
  private hostWithout(seat: number) {
    if (this.held.host !== seat) return this.held.host;
    return this.joined.find((each) => each !== seat && this.held.players.some((p) => p.seat === each && !p.away)) ?? null;
  }

  tell(told: Told) {
    if (told.name !== "leave" && told.name !== "away") this.heardAt = this.now;
    this.held.hear(told);
    this.coming.told.push(told);
  }

  // 묶음을 만들기만 한다. 언제 받을지는 부른 쪽이 정한다.
  close() {
    this.now++;
    while (this.events[0] && this.events[0].at <= this.now) {
      const { seat, value } = this.events.shift()!;
      this.tell({ name: "event", value, sender: seat });
    }
    const bundle = this.coming;
    bundle.tick = this.tick;
    while (this.sent[0] && this.sent[0].at <= this.now) {
      const { seat, value } = this.sent.shift()!;
      // 같은 값은 보낸 것으로 치지 않는다.
      if (String(value) !== String(this.held.states[seat]?.[0])) this.heardAt = this.now;
      bundle.states.set(seat, value);
      (this.held.states[seat] ??= {})[0] = value;
    }
    this.log.push(bundle);
    this.coming = { tick: 0, told: [], states: new Map() };
    if (this.now - this.heardAt >= IDLE_TICKS) for (const window of this.windows) if (window.phase !== "closed") window.close("idle");
    return bundle;
  }
}
