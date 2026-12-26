// 판의 길. 방의 알림으로 판 머리를 쓰고 받고, 열을 세워 굳은 판을 열고 민다. 내 입력과 합을 방에 싣고 앞선 판을 만든다.
import { aheadOf } from "./ahead.ts";
import { ScreenClock } from "./clock.ts";
import { COUNTDOWN_TICKS, FirmRound, type States } from "./firm.ts";
import { Inputs } from "./inputs.ts";
import type { Move, Round } from "./round.ts";
import {
  CELLS_PER_SECOND, CHECK_EVERY_STEPS, OPENS_AFTER_SECONDS, PING_MAX_MS, PING_MIN_MS, ROOM_SEED, TICKS_PER_SECOND,
} from "./tuning.ts";
import { HEADER_KEY, readHeader, readState, roundByteOf, STATE_KEY, unwrap, writeHeader, writeState, type RoundHeader } from "./values.ts";

type Sent = { sent: true } | { sent: false; reason: string };
// 방에서 쓰는 것만 적는다.
export interface RoomLike {
  readonly me: number;
  readonly host: number;
  readonly syncTick: number;
  readonly players: readonly { seat: number }[];
  readonly states: States;
  readonly shared: Record<number, unknown>;
  set(key: number, value: Uint8Array): Sent;
  setShared(key: number, value: Uint8Array): Sent;
  on(name: "tick", heard: (tick: number) => void): void;
  on(name: "shared", heard: (key: number, value: unknown) => void): void;
  on(name: "leave", heard: (seat: number) => void): void;
}

export class RoundPath {
  // 판이 열리기 전에는 null
  firm: FirmRound | null = null;
  // 화면이 그리는 앞선 판과 그 걸음. 판이 열리면 있다.
  ahead!: Round;
  aheadSteps = 0;
  // 앞선 판을 만든 뒤에 박자가 닿았거나 내 입력이 바뀌었다.
  stale = false;
  // 판이 끝나면 콘솔과 화면에 적는 것
  readonly tally = { pressed: 0, onTime: 0, frames: 0, leadSumMs: 0, leadMaxMs: 0, longestTickMs: 0 };
  // 여는 박자가 지난 뒤에 들어와 이 판에 서지 못한다.
  readonly late: boolean;
  private readonly room: RoomLike;
  private header: RoundHeader | null;
  private now: number;
  private gone: number[] = [];
  private readonly inputs = new Inputs();
  private readonly clock = new ScreenClock();
  private readonly time: () => number;
  private returned: number | undefined;
  private pingAt = 0;
  // look이 앞에 돌려준 걸음
  private shown = 0;
  private sent = 0;
  private checked = 0;
  private checksum = 0;

  constructor(room: RoomLike, time = () => performance.now()) {
    this.room = room;
    this.time = time;
    this.now = room.syncTick;
    this.header = readHeader(room.shared[HEADER_KEY], this.now);
    this.late = this.header !== null && this.header.opensAt <= this.now;
    room.on("shared", (key, value) => {
      if (key === HEADER_KEY && !this.firm) this.header = readHeader(value, this.now);
    });
    room.on("leave", (seat) => this.gone.push(seat));
    room.on("tick", (tick) => {
      const from = time();
      this.tick(tick, from);
      this.tally.longestTickMs = Math.max(this.tally.longestTickMs, time() - from);
    });
    if (!this.header && room.host === room.me) {
      this.warnUnsent(room.setShared(HEADER_KEY, writeHeader({ number: 1, opensAt: this.now + OPENS_AFTER_SECONDS * TICKS_PER_SECOND })));
    }
  }

  // 판이 열릴 때까지 남은 초. 판 머리가 아직 닿지 않았으면 null
  get secondsToOpen() {
    return this.header && Math.ceil((this.header.opensAt - this.now) / TICKS_PER_SECOND);
  }

  get me() {
    return this.firm!.round.runners.find((r) => r.seat === this.room.me)!;
  }

  get roundTripMs() {
    return this.clock.roundTripMs;
  }

  ask(move: Move) {
    if (!this.firm || !this.inputs.ask(move, this.ahead.runners[this.me.id]!, this.aheadSteps)) return false;
    this.stale = true;
    this.send();
    return true;
  }

  // 그리는 프레임마다 부른다. 화면이 그릴 걸음(실수)을 돌려준다. away면 한동안 그리지 못했다.
  look(now: number, seconds: number, away: boolean) {
    if (away) this.clock.jump();
    const running = this.stepAt(now) > 0;
    this.clock.moveLead(seconds, running);
    if (this.me.rank === null) {
      if (now >= this.pingAt) this.send();
      if (running) {
        this.tally.frames++;
        this.tally.leadSumMs += this.clock.leadMs;
        this.tally.leadMaxMs = Math.max(this.tally.leadMaxMs, this.clock.leadMs);
      }
    }
    this.shown = Math.max(this.stepAt(now), away ? 0 : this.shown);
    return this.shown;
  }

  // 앞선 판을 다시 만든다. passed는 굳은 판 뒤의 걸음마다 그 걸음을 간 판을 받는다.
  foresee(upToStep: number, passed: (round: Round) => void) {
    const { me } = this.room;
    const { start, kept } = this.inputs;
    const inputs = { ...this.firm!.waiting(this.room.states), [me]: [...kept] };
    this.ahead = aheadOf(this.firm!, upToStep, { starts: start === null ? {} : { [me]: start }, inputs }, passed);
    this.aheadSteps = Math.max(upToStep, this.firm!.steps);
    this.inputs.waiting = inputs[me]!;
    this.stale = false;
  }

  private stepAt(now: number) {
    return ((this.clock.tickAt(now) - this.header!.opensAt - COUNTDOWN_TICKS) * CELLS_PER_SECOND) / TICKS_PER_SECOND;
  }

  private tick(tick: number, now: number) {
    this.now = unwrap(tick, this.now);
    this.clock.hear(this.now, now);
    const returned = readState(this.room.states[this.room.me]?.[STATE_KEY])?.sent;
    if (returned !== undefined && returned !== this.returned) this.clock.returned(returned, this.now);
    this.returned = returned;
    if (this.late || !this.header) return;
    if (!this.firm) {
      if (this.now < this.header.opensAt) return;
      this.gone = [];
      this.firm = new FirmRound(this.header, this.room.players.map((p) => p.seat), ROOM_SEED);
      this.foresee(0, () => {});
      this.send();
      return;
    }
    this.stale = true;
    const { round, steps } = this.firm;
    this.firm.tick(this.room.states, this.gone);
    if (this.firm.steps === steps) return;
    this.eat();
    const checks = this.firm.steps % CHECK_EVERY_STEPS === 0;
    if (!checks && !round.ended) return;
    const checksum = round.checksum();
    console.log(`${round.ended ? "끝" : "합"} ${this.firm.steps} ${checksum.toString(16).padStart(8, "0")}`);
    if (!checks) return;
    this.checked = this.firm.steps;
    this.checksum = checksum;
    this.send();
  }

  // 굳은 판이 내 입력을 먹었으면 실은 걸음에 먹었는지 센다.
  private eat() {
    const eaten = this.firm!.eatenBy(this.room.me);
    if (eaten === this.inputs.first) return;
    const onTime = this.inputs.kept[0]?.step === this.firm!.steps;
    this.inputs.drop(eaten);
    this.clock.ate(onTime);
    this.tally.pressed++;
    if (onTime) this.tally.onTime++;
  }

  private send() {
    const now = this.time();
    this.sent = (this.sent + 1) & 255;
    this.clock.sent(this.sent, now);
    // 박자와 어긋난 때에 재야 왕복이 크게 잡히지 않는다.
    this.pingAt = now + PING_MIN_MS + Math.random() * (PING_MAX_MS - PING_MIN_MS);
    this.warnUnsent(this.room.set(STATE_KEY, writeState({
      roundByte: roundByteOf(this.header!.number),
      sent: this.sent,
      checked: this.checked,
      checksum: this.checksum,
      start: this.inputs.start,
      first: this.inputs.first & 255,
      inputs: this.inputs.kept,
    })));
  }

  private warnUnsent(answer: Sent) {
    if (!answer.sent) console.warn(`방에 보내지 못했다: ${answer.reason}`);
  }
}
