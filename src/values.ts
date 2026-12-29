// 방을 지나는 값의 모양. 바이트 배치는 멀티플레이 설계 3.2, 3.3, 3.4에 있다.
import type { Dir, Move } from "./round.ts";
import { RESULT_SECONDS, RUNNERS, TICKS_PER_SECOND } from "./tuning.ts";

// 상태 값의 키
export const STATE_KEY = 0;
// 공유 값의 키
export const ROOM_KEY = 0;
export const HEADER_KEY = 1;

export const INPUTS_KEPT = 8;
const STATE_HEAD = 10;
const START_AS_IS = 255;
const JUMP = 4;
const ROUND_BYTES = 255;
const ROOM_BYTES = 5;
const PUBLIC = 0;
const PRIVATE = 2;
const HEADER_HEAD = 11;
const LINE_BYTES = 8;
// 판 머리의 줄 수 바이트에서, AI 없는 판
const NO_AI = 128;
// 결과의 길이. 판 머리는 이보다 앞날의 여는 박자를 싣지 않는다.
export const RESULT_TICKS = RESULT_SECONDS * TICKS_PER_SECOND;
// 이벤트의 종류
const KEEP_OPEN = 0;
const ASK = 1;
const PART = 2;
const PART_HEAD = 4;
// 방의 스크립트가 값에 붙이는 머리
const VALUE_HEAD = 1;
const RECORD_HEAD = 13;
const NO_HEIR = 255;
// 기록의 열에서, AI 없는 판
const NO_AI_ROW = 1 << 15;
// 255의 배수라, 한 바퀴 돌 때도 판 번호 바이트가 이웃한 판에서 겹치지 않는다.
export const ROUND_NUMBERS = 65280;

export interface Input { step: number; move: Move }
export interface State {
  roundByte: number;
  // 보냄 번호
  sent: number;
  // 합을 잰 걸음과 그 합
  checked: number;
  checksum: number;
  // 출발할 쪽. 고르지 않았으면 null
  start: Dir | null;
  // inputs[0]의 번호
  first: number;
  inputs: Input[];
}
// 결과의 한 줄. who는 사람이면 자리 번호, AI면 AI_ORDER의 차례 + RUNNERS다. name은 줄인 이름의 아래 16비트고 AI는 0이다.
export interface Line { who: number; rank: number; score: number; name: number }
export interface RoundHeader {
  number: number;
  opensAt: number;
  // 앞 판 1등의 연승과 줄인 이름. 1등이 사람이 아니면 0
  streak: number;
  winner: number;
  // 앞 판의 결과. 앞 판이 없으면 빈다.
  lines: Line[];
  // AI 없이 사람만 뛰는 비밀방
  friendsOnly?: boolean;
}

// 자른 박자까지의 판. 입력의 걸음은 먹은 걸음이다.
export interface RoundRecord {
  openedAt: number;
  cutAt: number;
  // 앞 판의 1등이 안고 온 것
  heir: { seat: number; carried: number; streak: number } | null;
  // 자리 번호가 작은 차례다.
  row: { seat: number; start: Dir; eaten: Input[] }[];
  // 나간 사람과 탈락으로 치는 걸음
  gone: { seat: number; step: number }[];
  friendsOnly?: boolean;
}
export type RoomEvent =
  | { kind: "ask"; roundByte: number; seat: number }
  | { kind: "part"; roundByte: number; index: number; count: number; bytes: Uint8Array };

export const roundByteOf = (number: number) => (number % ROUND_BYTES) + 1;

// 방의 16비트 박자를 near에 가장 가까운 수로 편다.
export const unwrap = (tick: number, near: number) => near + ((tick - near + 32768) & 65535) - 32768;

const packInput = ({ step, move }: Input) => (step << 3) | (move === "jump" ? JUMP : move);
function unpackInput(packed: number): Input | null {
  const move = packed & 7;
  return move > JUMP ? null : { step: packed >> 3, move: move === JUMP ? "jump" : (move as Dir) };
}

export function writeState(state: State) {
  const bytes = new Uint8Array(STATE_HEAD + state.inputs.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, state.roundByte);
  view.setUint8(1, state.sent);
  view.setUint16(2, state.checked);
  view.setUint32(4, state.checksum);
  view.setUint8(8, state.start ?? START_AS_IS);
  view.setUint8(9, state.first);
  state.inputs.forEach((input, i) => view.setUint16(STATE_HEAD + i * 2, packInput(input)));
  return bytes;
}

// 모양이 틀리면 null이다.
export function readState(value: unknown): State | null {
  if (!(value instanceof Uint8Array)) return null;
  const count = (value.length - STATE_HEAD) / 2;
  if (!Number.isInteger(count) || count < 0 || count > INPUTS_KEPT) return null;
  const view = new DataView(value.buffer, value.byteOffset, value.length);
  const start = view.getUint8(8);
  if (start > 3 && start !== START_AS_IS) return null;
  const inputs: Input[] = [];
  for (let i = 0; i < count; i++) {
    const input = unpackInput(view.getUint16(STATE_HEAD + i * 2));
    if (!input) return null;
    inputs.push(input);
  }
  return {
    roundByte: view.getUint8(0),
    sent: view.getUint8(1),
    checked: view.getUint16(2),
    checksum: view.getUint32(4),
    start: start === START_AS_IS ? null : (start as Dir),
    first: view.getUint8(9),
    inputs,
  };
}

// 로그인 이름을 32비트로 줄인다(FNV-1a).
export function shorten(login: string | null) {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(login ?? "")) hash = Math.imul(hash ^ byte, 0x01000193);
  return hash >>> 0;
}

export function writeRoom(seed: number, isPrivate = false) {
  const bytes = new Uint8Array(ROOM_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, isPrivate ? PRIVATE : PUBLIC);
  view.setUint32(1, seed);
  return bytes;
}

// 방의 씨앗. 모양이 틀리면 null이다.
export function readRoom(value: unknown) {
  if (!(value instanceof Uint8Array) || value.length !== ROOM_BYTES || (value[0] !== PUBLIC && value[0] !== PRIVATE)) return null;
  return new DataView(value.buffer, value.byteOffset, value.length).getUint32(1);
}

export const isPrivateRoom = (value: unknown) => readRoom(value) !== null && (value as Uint8Array)[0] === PRIVATE;

export function writeHeader({ number, opensAt, streak, winner, lines, friendsOnly }: RoundHeader) {
  const bytes = new Uint8Array(HEADER_HEAD + lines.length * LINE_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, number);
  view.setUint16(2, opensAt);
  view.setUint16(4, streak);
  view.setUint32(6, winner);
  view.setUint8(10, lines.length | (friendsOnly ? NO_AI : 0));
  lines.forEach(({ who, rank, score, name }, i) => {
    const at = HEADER_HEAD + i * LINE_BYTES;
    view.setUint8(at, who);
    view.setUint8(at + 1, rank);
    view.setUint32(at + 2, score);
    view.setUint16(at + 6, name);
  });
  return bytes;
}

// now는 판 머리를 받은 때의 박자다. 여는 박자는 now + RESULT_TICKS를 넘지 않게 편다(멀티플레이 설계 2.6). 모양이 틀리면 null이다.
export function readHeader(value: unknown, now: number): RoundHeader | null {
  if (!(value instanceof Uint8Array) || value.length < HEADER_HEAD) return null;
  const view = new DataView(value.buffer, value.byteOffset, value.length);
  const number = view.getUint16(0);
  const friendsOnly = view.getUint8(10) >= NO_AI;
  const count = view.getUint8(10) % NO_AI;
  if (number >= ROUND_NUMBERS || (count !== 0 && (friendsOnly ? count < 2 : count !== RUNNERS)) || value.length !== HEADER_HEAD + count * LINE_BYTES) return null;
  const lines = Array.from({ length: count }, (_, i): Line => {
    const at = HEADER_HEAD + i * LINE_BYTES;
    return { who: view.getUint8(at), rank: view.getUint8(at + 1), score: view.getUint32(at + 2), name: view.getUint16(at + 6) };
  });
  const people = lines.filter(({ who }) => who < RUNNERS).length;
  if (friendsOnly && people < count) return null;
  // 사람이 채우고 남은 AI만 있다.
  if (lines.some(({ who }) => who >= RUNNERS * 2 - people) || new Set(lines.map(({ who }) => who)).size !== count) return null;
  return { number, opensAt: unwrap(view.getUint16(2), now + RESULT_TICKS - 32767), streak: view.getUint16(4), winner: view.getUint32(6), lines, ...(friendsOnly && { friendsOnly }) };
}

// 받는 쪽은 모르는 종류로 버린다. 방이 조용한 시간을 다시 세게만 한다.
export const writeKeepOpen = () => Uint8Array.of(KEEP_OPEN);

export const writeAsk = (roundByte: number, seat: number) => Uint8Array.of(ASK, roundByte, seat);

// 기록을 한 이벤트에 들어가는 만큼씩 자른다.
export function writeParts(roundByte: number, record: Uint8Array, eventBytes: number) {
  const room = eventBytes - VALUE_HEAD - PART_HEAD;
  const count = Math.ceil(record.length / room);
  return Array.from({ length: count }, (_, i) => Uint8Array.of(PART, roundByte, i, count, ...record.subarray(i * room, (i + 1) * room)));
}

// 모르는 종류이거나 모양이 틀리면 null이다.
export function readEvent(value: unknown): RoomEvent | null {
  if (!(value instanceof Uint8Array)) return null;
  const [kind, roundByte, third, count] = value as unknown as [number, number, number, number];
  if (kind === ASK && value.length === 3) return { kind: "ask", roundByte, seat: third };
  if (kind === PART && value.length > PART_HEAD && third < count) return { kind: "part", roundByte, index: third, count, bytes: value.subarray(PART_HEAD) };
  return null;
}

export function writeRecord({ openedAt, cutAt, heir, row, gone, friendsOnly }: RoundRecord) {
  const pairs = [
    ...row.map(({ start, eaten }) => (start << 14) | eaten.length),
    ...row.flatMap(({ eaten }) => eaten.map(packInput)),
    ...gone.map(({ seat, step }) => (step << 4) | seat),
  ];
  const bytes = new Uint8Array(RECORD_HEAD + pairs.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, openedAt);
  view.setUint16(2, cutAt);
  view.setUint16(4, row.reduce((bits, { seat }) => bits | (1 << seat), friendsOnly ? NO_AI_ROW : 0));
  view.setUint8(6, heir?.seat ?? NO_HEIR);
  view.setUint32(7, heir?.carried ?? 0);
  view.setUint16(11, heir?.streak ?? 0);
  pairs.forEach((pair, i) => view.setUint16(RECORD_HEAD + i * 2, pair));
  return bytes;
}

// now는 기록을 읽는 박자다. 모양이 틀리면 null이다.
export function readRecord(bytes: Uint8Array, now: number): RoundRecord | null {
  if (bytes.length < RECORD_HEAD || (bytes.length - RECORD_HEAD) % 2 !== 0) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const openedAt = unwrap(view.getUint16(0), now);
  const cutAt = unwrap(view.getUint16(2), now);
  const friendsOnly = view.getUint16(4) >= NO_AI_ROW;
  const bits = view.getUint16(4) % NO_AI_ROW;
  if (openedAt > cutAt || cutAt > now || bits === 0 || bits >= 1 << RUNNERS) return null;
  const stands = (seat: number) => seat < RUNNERS && (bits & (1 << seat)) !== 0;
  const heir = view.getUint8(6);
  if (heir !== NO_HEIR && !stands(heir)) return null;
  const seats = Array.from({ length: RUNNERS }, (_, seat) => seat).filter(stands);
  const pairs = Array.from({ length: (bytes.length - RECORD_HEAD) / 2 }, (_, i) => view.getUint16(RECORD_HEAD + i * 2));
  if (pairs.length < seats.length) return null;
  const heads = pairs.splice(0, seats.length);
  const row: RoundRecord["row"] = [];
  for (const [i, head] of heads.entries()) {
    const count = head & 16383;
    if (pairs.length < count) return null;
    const eaten = pairs.splice(0, count).map(unpackInput);
    if (!eaten.every((input) => input !== null)) return null;
    row.push({ seat: seats[i]!, start: (head >> 14) as Dir, eaten });
  }
  const gone = pairs.map((pair) => ({ seat: pair & 15, step: pair >> 4 }));
  if (!gone.every(({ seat }) => stands(seat))) return null;
  return { openedAt, cutAt, heir: heir === NO_HEIR ? null : { seat: heir, carried: view.getUint32(7), streak: view.getUint16(11) }, row, gone, ...(friendsOnly && { friendsOnly }) };
}
