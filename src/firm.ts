// 굳은 판. 받은 박자까지만 민 판이라 모든 화면에서 같다. 규칙은 멀티플레이 설계 2.2, 2.4, 2.7에 있다.
import { randomFrom, Round, shuffled, type Dir, type Move } from "./round.ts";
import { AI_NAMES, CELLS_PER_SECOND, COUNTDOWN_SECONDS, RUNNERS, TICKS_PER_SECOND } from "./tuning.ts";
import { readState, roundByteOf, STATE_KEY, type Input, type RoundHeader, type RoundRecord } from "./values.ts";

export const COUNTDOWN_TICKS = COUNTDOWN_SECONDS * TICKS_PER_SECOND;

// 방의 states 그대로다: 자리 번호, 키 차례로 찾는다.
export type States = Record<number, Record<number, unknown> | undefined>;

function seedOf(roomSeed: number, number: number) {
  const mixed = Math.imul(roomSeed ^ number, 0x9e3779b1);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

// AI_ORDER의 자리마다 그 판의 이름
export function aiNamesOf(roomSeed: number, number: number) {
  return shuffled(AI_NAMES.length, randomFrom(seedOf(roomSeed, number))).map((i) => AI_NAMES[i]!);
}

// 판의 차례마다 생김새 번호. 사람은 제 자리의 것을, AI는 남은 것을 차례로 쓴다(멀티플레이 설계 3.3).
export function looksOf(roomSeed: number, seats: number[]) {
  const looks = shuffled(RUNNERS, randomFrom(roomSeed));
  const people = [...seats].sort((a, b) => a - b);
  return [...people.map((seat) => looks[seat]!), ...looks.filter((_, seat) => !people.includes(seat))];
}

// 이 걸음에 먹을 입력을 자리마다 하나씩 고른다. next는 그 자리가 다음에 먹을 것이고, 먹으면 ate로 알린다.
export function movesAt(round: Round, step: number, next: (seat: number) => Input | undefined, ate: (seat: number) => void) {
  const moves: (Move | undefined)[] = [];
  for (const { seat, rank, airLeft, dir } of round.runners) {
    if (seat === null || rank !== null || airLeft > 0) continue;
    const input = next(seat);
    if (!input || input.step > step) continue;
    ate(seat);
    if (input.move === "jump" || input.move % 2 !== dir % 2) moves[seat] = input.move;
  }
  return moves;
}

// 기록에서 그 걸음까지 나간 사람의 자리 번호
export const goneBy = ({ gone }: RoundRecord, step: number) => gone.filter((each) => each.step <= step).map(({ seat }) => seat);

export class FirmRound {
  readonly round: Round;
  // 민 걸음의 수
  steps = 0;
  private ticks = 0;
  private readonly roundByte: number;
  // 자리마다 출발한 쪽과 먹은 입력. 입력의 걸음은 먹은 걸음이다.
  readonly taken: Record<number, { start: Dir; eaten: Input[] }> = {};

  constructor(header: RoundHeader, seats: number[], roomSeed: number) {
    this.round = new Round(seedOf(roomSeed, header.number), seats, !header.friendsOnly);
    this.roundByte = roundByteOf(header.number);
    const looks = looksOf(roomSeed, seats);
    for (const r of this.round.runners) r.look = looks[r.id]!;
    for (const { seat, dir } of this.round.runners) if (seat !== null) this.taken[seat] = { start: dir, eaten: [] };
  }

  eatenBy(seat: number) {
    return this.taken[seat]!.eaten.length;
  }

  // 한 박자. gone은 판이 열린 뒤 지금까지 나간 사람의 자리 번호다.
  tick(states: States, gone: number[]) {
    if (this.round.ended) return;
    this.ticks++;
    if (this.steps === 0) this.turnAtStart(states);
    if (this.due <= this.steps) return;
    const waiting = this.waiting(states);
    this.step((seat) => waiting[seat]![0], gone);
  }

  // 새로 만든 굳은 판을 기록의 자른 박자까지 민다. passed는 걸음마다 부른다.
  replay(record: RoundRecord, passed: () => void) {
    const { runners } = this.round;
    const written: Record<number, Input[]> = {};
    for (const { seat, start, eaten } of record.row) {
      written[seat] = eaten;
      runners.find((r) => r.seat === seat)!.dir = start;
    }
    const { heir } = record;
    if (heir) Object.assign(runners.find((r) => r.seat === heir.seat)!, { carried: heir.carried, streak: heir.streak });
    this.ticks = record.cutAt - record.openedAt;
    while (this.steps < this.due && !this.round.ended) {
      this.step((seat) => written[seat]![this.eatenBy(seat)], goneBy(record, this.steps + 1));
      passed();
    }
  }

  // 지금 박자까지 갔어야 할 걸음
  private get due() {
    return Math.floor(((this.ticks - COUNTDOWN_TICKS) * CELLS_PER_SECOND) / TICKS_PER_SECOND);
  }

  private step(next: (seat: number) => Input | undefined, gone: number[]) {
    this.steps++;
    const moves = movesAt(this.round, this.steps, next, (seat) => this.taken[seat]!.eaten.push({ step: this.steps, move: next(seat)!.move }));
    this.round.step(moves, gone);
  }

  // 자리마다 닿았지만 아직 먹지 않은 입력
  waiting(states: States) {
    const waiting: Record<number, Input[]> = {};
    for (const { seat } of this.round.runners) {
      if (seat === null) continue;
      const state = this.stateOf(states, seat);
      waiting[seat] = state ? state.inputs.slice((this.eatenBy(seat) - state.first) & 255) : [];
    }
    return waiting;
  }

  private turnAtStart(states: States) {
    for (const r of this.round.runners) if (r.seat !== null) this.taken[r.seat]!.start = r.dir = this.stateOf(states, r.seat)?.start ?? r.dir;
  }

  private stateOf(states: States, seat: number) {
    const state = readState(states[seat]?.[STATE_KEY]);
    return state?.roundByte === this.roundByte ? state : null;
  }
}
