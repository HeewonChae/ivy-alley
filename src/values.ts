// 방을 지나는 값의 모양. 바이트 배치는 멀티플레이 설계 3.2, 3.3에 있다.
import type { Dir, Move } from "./round.ts";

export const STATE_KEY = 0;
export const HEADER_KEY = 1;

export const INPUTS_KEPT = 8;
const STATE_HEAD = 10;
const START_AS_IS = 255;
const JUMP = 4;
const ROUND_BYTES = 255;
// 판 번호와 여는 박자. 결과와 연승의 자리는 판이 이어질 때 붙인다.
const HEADER_BYTES = 4;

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
export interface RoundHeader { number: number; opensAt: number }

export const roundByteOf = (number: number) => (number % ROUND_BYTES) + 1;

// 방의 16비트 박자를 near에 가장 가까운 수로 편다.
export const unwrap = (tick: number, near: number) => near + ((tick - near + 32768) & 65535) - 32768;

export function writeState(state: State) {
  const bytes = new Uint8Array(STATE_HEAD + state.inputs.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, state.roundByte);
  view.setUint8(1, state.sent);
  view.setUint16(2, state.checked);
  view.setUint32(4, state.checksum);
  view.setUint8(8, state.start ?? START_AS_IS);
  view.setUint8(9, state.first);
  state.inputs.forEach(({ step, move }, i) => view.setUint16(STATE_HEAD + i * 2, (step << 3) | (move === "jump" ? JUMP : move)));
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
    const packed = view.getUint16(STATE_HEAD + i * 2);
    const move = packed & 7;
    if (move > JUMP) return null;
    inputs.push({ step: packed >> 3, move: move === JUMP ? "jump" : (move as Dir) });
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

export function writeHeader({ number, opensAt }: RoundHeader) {
  const bytes = new Uint8Array(HEADER_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, number);
  view.setUint16(2, opensAt);
  return bytes;
}

// near는 판 머리를 받은 때의 박자다. 모양이 틀리면 null이다.
export function readHeader(value: unknown, near: number): RoundHeader | null {
  if (!(value instanceof Uint8Array) || value.length !== HEADER_BYTES) return null;
  const view = new DataView(value.buffer, value.byteOffset, value.length);
  return { number: view.getUint16(0), opensAt: unwrap(view.getUint16(2), near) };
}
