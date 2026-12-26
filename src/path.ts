// 판의 길. 방의 알림으로 판 머리를 쓰고 받고, 열을 세워 굳은 판을 열고 민다. 내 입력과 합을 방에 싣는다.
import { FirmRound, type States } from "./firm.ts";
import { Inputs } from "./inputs.ts";
import type { Move } from "./round.ts";
import { CHECK_EVERY_STEPS, OPENS_AFTER_SECONDS, ROOM_SEED, TICKS_PER_SECOND } from "./tuning.ts";
import { HEADER_KEY, readHeader, roundByteOf, STATE_KEY, unwrap, writeHeader, writeState, type RoundHeader } from "./values.ts";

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
  // 여는 박자가 지난 뒤에 들어와 이 판에 서지 못한다.
  readonly late: boolean;
  private readonly room: RoomLike;
  private header: RoundHeader | null;
  private now: number;
  private gone: number[] = [];
  private readonly inputs = new Inputs();
  private sent = 0;
  private checked = 0;
  private checksum = 0;

  constructor(room: RoomLike) {
    this.room = room;
    this.now = room.syncTick;
    this.header = readHeader(room.shared[HEADER_KEY], this.now);
    this.late = this.header !== null && this.header.opensAt <= this.now;
    room.on("shared", (key, value) => {
      if (key === HEADER_KEY && !this.firm) this.header = readHeader(value, this.now);
    });
    room.on("leave", (seat) => this.gone.push(seat));
    room.on("tick", (tick) => this.tick(tick));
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

  ask(move: Move) {
    if (this.firm && this.inputs.ask(move, this.me, this.firm.steps)) this.send();
  }

  private tick(tick: number) {
    this.now = unwrap(tick, this.now);
    if (this.late || !this.header) return;
    if (!this.firm) {
      if (this.now < this.header.opensAt) return;
      this.gone = [];
      this.firm = new FirmRound(this.header, this.room.players.map((p) => p.seat), ROOM_SEED);
      this.send();
      return;
    }
    const { round, steps } = this.firm;
    this.firm.tick(this.room.states, this.gone);
    if (this.firm.steps === steps) return;
    this.inputs.drop(this.firm.eatenBy(this.room.me));
    const onTime = this.firm.steps % CHECK_EVERY_STEPS === 0;
    if (!onTime && !round.ended) return;
    const checksum = round.checksum();
    console.log(`${round.ended ? "끝" : "합"} ${this.firm.steps} ${checksum.toString(16).padStart(8, "0")}`);
    if (!onTime) return;
    this.checked = this.firm.steps;
    this.checksum = checksum;
    this.send();
  }

  private send() {
    this.sent = (this.sent + 1) & 255;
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
