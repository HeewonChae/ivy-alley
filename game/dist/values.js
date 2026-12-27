import { RUNNERS } from "./tuning.js";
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
const HEADER_HEAD = 11;
const LINE_BYTES = 8;
// 255의 배수라, 한 바퀴 돌 때도 판 번호 바이트가 이웃한 판에서 겹치지 않는다.
export const ROUND_NUMBERS = 65280;
export const roundByteOf = (number) => (number % ROUND_BYTES) + 1;
// 방의 16비트 박자를 near에 가장 가까운 수로 편다.
export const unwrap = (tick, near) => near + ((tick - near + 32768) & 65535) - 32768;
export function writeState(state) {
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
export function readState(value) {
    if (!(value instanceof Uint8Array))
        return null;
    const count = (value.length - STATE_HEAD) / 2;
    if (!Number.isInteger(count) || count < 0 || count > INPUTS_KEPT)
        return null;
    const view = new DataView(value.buffer, value.byteOffset, value.length);
    const start = view.getUint8(8);
    if (start > 3 && start !== START_AS_IS)
        return null;
    const inputs = [];
    for (let i = 0; i < count; i++) {
        const packed = view.getUint16(STATE_HEAD + i * 2);
        const move = packed & 7;
        if (move > JUMP)
            return null;
        inputs.push({ step: packed >> 3, move: move === JUMP ? "jump" : move });
    }
    return {
        roundByte: view.getUint8(0),
        sent: view.getUint8(1),
        checked: view.getUint16(2),
        checksum: view.getUint32(4),
        start: start === START_AS_IS ? null : start,
        first: view.getUint8(9),
        inputs,
    };
}
// 로그인 이름을 32비트로 줄인다(FNV-1a).
export function shorten(login) {
    let hash = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(login ?? ""))
        hash = Math.imul(hash ^ byte, 0x01000193);
    return hash >>> 0;
}
export function writeRoom(seed) {
    const bytes = new Uint8Array(ROOM_BYTES);
    const view = new DataView(bytes.buffer);
    view.setUint8(0, PUBLIC);
    view.setUint32(1, seed);
    return bytes;
}
// 방의 씨앗. 모양이 틀리면 null이다.
export function readRoom(value) {
    if (!(value instanceof Uint8Array) || value.length !== ROOM_BYTES || value[0] !== PUBLIC)
        return null;
    return new DataView(value.buffer, value.byteOffset, value.length).getUint32(1);
}
export function writeHeader({ number, opensAt, streak, winner, lines }) {
    const bytes = new Uint8Array(HEADER_HEAD + lines.length * LINE_BYTES);
    const view = new DataView(bytes.buffer);
    view.setUint16(0, number);
    view.setUint16(2, opensAt);
    view.setUint16(4, streak);
    view.setUint32(6, winner);
    view.setUint8(10, lines.length);
    lines.forEach(({ who, rank, score, name }, i) => {
        const at = HEADER_HEAD + i * LINE_BYTES;
        view.setUint8(at, who);
        view.setUint8(at + 1, rank);
        view.setUint32(at + 2, score);
        view.setUint16(at + 6, name);
    });
    return bytes;
}
// near는 판 머리를 받은 때의 박자다. 모양이 틀리면 null이다.
export function readHeader(value, near) {
    if (!(value instanceof Uint8Array) || value.length < HEADER_HEAD)
        return null;
    const view = new DataView(value.buffer, value.byteOffset, value.length);
    const number = view.getUint16(0);
    const count = view.getUint8(10);
    if (number >= ROUND_NUMBERS || (count !== 0 && count !== RUNNERS) || value.length !== HEADER_HEAD + count * LINE_BYTES)
        return null;
    const lines = Array.from({ length: count }, (_, i) => {
        const at = HEADER_HEAD + i * LINE_BYTES;
        return { who: view.getUint8(at), rank: view.getUint8(at + 1), score: view.getUint32(at + 2), name: view.getUint16(at + 6) };
    });
    const people = lines.filter(({ who }) => who < RUNNERS).length;
    // 사람이 채우고 남은 AI만 있다.
    if (lines.some(({ who }) => who >= RUNNERS * 2 - people) || new Set(lines.map(({ who }) => who)).size !== count)
        return null;
    return { number, opensAt: unwrap(view.getUint16(2), near), streak: view.getUint16(4), winner: view.getUint32(6), lines };
}
