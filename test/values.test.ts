import assert from "node:assert/strict";
import test from "node:test";
import {
  isPrivateRoom, readEvent, readHeader, readRecord, readRoom, readState, roundByteOf, shorten, unwrap, writeAsk, writeHeader, writeKeepOpen, writeParts,
  writeRecord, writeRoom, writeState,
  type Input, type Line, type RoundHeader, type RoundRecord, type State,
} from "../src/values.ts";

// 방의 스크립트가 재는 크기: 값의 머리 1바이트와 키의 머리 3바이트가 붙는다. 정원이 열인 방에서 한 사람의 몫은 51바이트다.
const HEADS = 4;
const SHARE = 51;

const inputs: Input[] = [0, 1, 2, 3, "jump", 0, 1, "jump"].map((move, i) => ({ step: 2637 - i, move: move as Input["move"] }));
const full: State = { roundByte: 255, sent: 200, checked: 2610, checksum: 0xfedcba98, start: 3, first: 250, inputs };

test("상태 값은 쓰고 읽으면 같고, 입력 여덟 개가 차도 한 사람의 몫 안이다", () => {
  const bytes = writeState(full);
  assert.deepEqual(readState(bytes), full);
  assert.equal(bytes.length + HEADS, 30);
  assert.ok(bytes.length + HEADS <= SHARE);
  const empty = { ...full, start: null, inputs: [] };
  assert.deepEqual(readState(writeState(empty)), empty);
});

test("모양이 틀린 상태 값은 없는 값이다", () => {
  const changed = (at: number, value: number) => writeState(full).map((byte, i) => (i === at ? value : byte));
  const nine = new Uint8Array(28);
  for (const value of [undefined, null, 3, [1, 2], new Uint8Array(0), new Uint8Array(9), new Uint8Array(11), nine, changed(8, 4), changed(11, 5)]) {
    assert.equal(readState(value), null);
  }
});

// 사람 셋(자리 0, 4, 9)과 AI 일곱
const lines: Line[] = [16, 4, 10, 11, 0, 12, 13, 9, 14, 15].map((who, i) => ({ who, rank: i + 1, score: 0xfffffff0 + i, name: who < 10 ? 65535 - i : 0 }));
const header: RoundHeader = { number: 65279, opensAt: 65636, streak: 65535, winner: 0xfedcba98, lines };

test("판 머리는 쓰고 읽으면 같고, 결과 열 줄이 차도 한도 안이고, 여는 박자는 받은 때의 50박자 뒤를 넘지 않게 편다", () => {
  const bytes = writeHeader(header);
  assert.deepEqual(readHeader(bytes, 65586), header);
  assert.equal(readHeader(bytes, 65585)!.opensAt, 100);
  assert.equal(bytes.length, 91);
  const first = { number: 1, opensAt: -3, streak: 0, winner: 0, lines: [] };
  assert.deepEqual(readHeader(writeHeader(first), 5), first);
});

test("모양이 틀린 판 머리는 없는 값이다", () => {
  const changed = (at: number, value: number) => writeHeader(header).map((byte, i) => (i === at ? value : byte));
  const wrong = [
    undefined, "판", new Uint8Array(0), new Uint8Array(4), new Uint8Array(12), writeHeader(header).slice(0, 90), writeHeader({ ...header, lines: lines.slice(1) }),
    writeHeader({ ...header, number: 65280 }),
    // 줄 수, 없는 AI(사람 셋이면 16까지다), 두 번 온 사람과 AI
    changed(10, 9), changed(11, 17), changed(11, 255), changed(11, 4), changed(11, 10),
  ];
  for (const value of wrong) assert.equal(readHeader(value, 0), null);
});

test("AI 없는 판의 판 머리는 쓰고 읽으면 같고, 줄이 0이거나 사람만 둘에서 열일 때만 받는다", () => {
  const people = (count: number): Line[] => Array.from({ length: count }, (_, i) => ({ who: 9 - i, rank: i + 1, score: 7, name: i }));
  const of = (lines: Line[]): RoundHeader => ({ ...header, lines, friendsOnly: true });
  for (const count of [0, 2, 3, 10]) {
    const bytes = writeHeader(of(people(count)));
    assert.deepEqual(readHeader(bytes, 65600), of(people(count)));
    // 줄 수의 맨 윗비트만 다르다.
    assert.deepEqual([bytes[10], bytes.length], [128 + count, 11 + 8 * count]);
  }
  const ai = { who: 10, rank: 3, score: 0, name: 0 };
  for (const lines of [people(1), [...people(10), ai], [...people(2), ai], [...people(2), people(1)[0]!], [ai, ...people(9)]]) assert.equal(readHeader(writeHeader(of(lines)), 0), null);
  // AI를 넣은 판의 줄 수로는 받지 않는다.
  assert.equal(readHeader(writeHeader({ ...of(people(3)), friendsOnly: false }), 0), null);
});

test("방의 값은 쓰고 읽으면 같고, 모양이 틀리면 없는 값이다", () => {
  assert.equal(readRoom(writeRoom(0xfedcba98)), 0xfedcba98);
  assert.equal(writeRoom(1).length, 5);
  for (const value of [undefined, 7, new Uint8Array(4), new Uint8Array(6), new Uint8Array([1, 0, 0, 0, 7])]) assert.equal(readRoom(value), null);
});

test("비밀방의 값도 씨앗을 읽고, 종류로 공개 방과 갈린다", () => {
  assert.equal(readRoom(writeRoom(0xfedcba98, true)), 0xfedcba98);
  assert.deepEqual([writeRoom(7, true), writeRoom(7), 7, new Uint8Array([2, 0])].map(isPrivateRoom), [true, false, false, false]);
});

test("방을 열어 두는 이벤트는 1바이트고, 받는 쪽은 버린다", () => {
  assert.deepEqual([...writeKeepOpen()], [0]);
  assert.equal(readEvent(writeKeepOpen()), null);
});

test("이름은 UTF-8 바이트의 FNV-1a로 줄인다", () => {
  assert.deepEqual(["", "a", "foobar", "담"].map(shorten), [0x811c9dc5, 0xe40c292c, 0xbf9cf968, shorten("담")]);
  assert.notEqual(shorten("담"), shorten("장"));
});

test("박자는 앞에 받은 박자에 가장 가까운 수로 편다", () => {
  assert.deepEqual([unwrap(65535, 65534), unwrap(0, 65535), unwrap(5, 65536 * 3 - 1), unwrap(65535, 0)], [65535, 65536, 65536 * 3 + 5, -1]);
});

test("판 번호 바이트는 0이 아니고 이웃한 판에서 다르다", () => {
  assert.deepEqual([1, 254, 255, 65279, 0].map(roundByteOf), [2, 255, 1, 255, 1]);
});

// 3.4의 표대로 손으로 적은 기록. 자리 1, 4, 9가 65530박자에 연 판을 50박자 뒤에 잘랐다.
const written = Uint8Array.of(
  // r0, 자른 박자, 열, 자리 4가 안고 온 65538점과 3연승
  0xff, 0xfa, 0x00, 0x2c, 0x02, 0x12, 4, 0x00, 0x01, 0x00, 0x02, 0x00, 0x03,
  // 자리 1은 왼쪽으로 출발해 둘을, 자리 4는 아래쪽으로 출발해 하나를 먹었고, 자리 9는 위쪽으로 출발했다.
  0xc0, 0x02, 0x80, 0x01, 0x00, 0x00,
  // 자리 1: 걸음 5에 위쪽, 걸음 9에 담 넘기. 자리 4: 걸음 3에 오른쪽
  0x00, 0x28, 0x00, 0x4c, 0x00, 0x19,
  // 자리 9가 걸음 300에 탈락한다.
  0x12, 0xc9,
);
const NOW = 65536 + 46;
const record: RoundRecord = {
  openedAt: 65530,
  cutAt: 65580,
  heir: { seat: 4, carried: 65538, streak: 3 },
  row: [
    { seat: 1, start: 3, eaten: [{ step: 5, move: 0 }, { step: 9, move: "jump" }] },
    { seat: 4, start: 2, eaten: [{ step: 3, move: 1 }] },
    { seat: 9, start: 0, eaten: [] },
  ],
  gone: [{ seat: 9, step: 300 }],
};

test("표대로 손으로 적은 기록을 읽으면 그 판이고, 쓰고 읽으면 같다", () => {
  assert.deepEqual(readRecord(written, NOW), record);
  assert.deepEqual(writeRecord(record), written);
  const plain: RoundRecord = { ...record, heir: null, gone: [] };
  assert.deepEqual(readRecord(writeRecord(plain), NOW), plain);
});

test("AI 없는 판의 기록은 열의 맨 윗비트만 다르다", () => {
  const friends = { ...record, friendsOnly: true };
  const bytes = writeRecord(friends);
  assert.deepEqual(readRecord(bytes, NOW), friends);
  assert.deepEqual(bytes, written.map((byte, i) => (i === 4 ? byte | 128 : byte)));
});

test("모양이 틀린 기록은 없는 값이다", () => {
  const changed = (at: number, ...values: number[]) => {
    const bytes = written.slice();
    bytes.set(values, at);
    return bytes;
  };
  const wrong = {
    "머리보다 짧다": written.slice(0, 12),
    "열보다 짧다": written.slice(0, 17),
    "열보다 짧고 먹은 것이 없다": Uint8Array.of(...written.slice(0, 13), 0, 0),
    "입력보다 짧다": written.slice(0, 23),
    "한 바이트 모자란다": written.slice(0, -1),
    "한 바이트 남는다": Uint8Array.of(...written, 0),
    "먹은 수가 남은 것보다 크다": changed(13, 0xff, 0xff),
    "열이 비었다": changed(4, 0, 0),
    "열이 비었고 다른 것도 없다": Uint8Array.of(0xff, 0xfa, 0x00, 0x2c, 0, 0, 255, 0, 0, 0, 0, 0, 0),
    "열에 9를 넘는 자리가 있다": changed(4, 0x06, 0x12),
    "안고 온 사람이 열에 없다": changed(6, 0),
    "안고 온 사람이 9를 넘는다": changed(6, 33),
    "나간 사람이 열에 없다": changed(26, 0xc8),
    "나간 사람이 9를 넘는다": changed(26, 0xcc),
    "움직임이 4를 넘는다": changed(20, 0x2d),
    "r0가 자른 박자보다 뒤다": changed(0, 0x00, 0x2d),
    "자른 박자가 지금보다 뒤다": changed(2, 0x00, 0x2f),
  };
  for (const [name, bytes] of Object.entries(wrong)) assert.equal(readRecord(bytes, NOW), null, name);
});

test("청하기와 조각은 쓰고 읽으면 같고, 있을 수 있는 가장 큰 기록도 조각마다 한도 안이다", () => {
  assert.deepEqual(writeAsk(7, 3), Uint8Array.of(1, 7, 3));
  assert.deepEqual(readEvent(writeAsk(7, 3)), { kind: "ask", roundByte: 7, seat: 3 });
  const many = (count: number) => Array.from({ length: count }, (): Input => ({ step: 2637, move: "jump" }));
  const seats = Array.from({ length: 10 }, (_, seat) => seat);
  // 맵의 빈칸마다 하나씩 먹었다.
  const longest = writeRecord({ ...record, row: seats.map((seat) => ({ seat, start: 3, eaten: many(seat === 0 ? 5174 : 0) })), gone: seats.map((seat) => ({ seat, step: 2637 })) });
  assert.equal(longest.length, 10401);
  for (const [bytes, eventBytes, count] of [[longest, 128, 85], [longest, 64, 177], [written, 128, 1]] as const) {
    const parts = writeParts(7, bytes, eventBytes);
    assert.equal(parts.length, count);
    // 값의 머리 1바이트가 붙는다.
    assert.ok(parts.every((part, i) => (i < count - 1 ? part.length + 1 === eventBytes : part.length < eventBytes)));
    const read = parts.map((part) => readEvent(part)!);
    assert.deepEqual(read.map((part) => part.kind === "part" && [part.roundByte, part.index, part.count]), parts.map((_, i) => [7, i, count]));
    assert.deepEqual(Uint8Array.from(read.flatMap((part) => (part.kind === "part" ? [...part.bytes] : []))), bytes);
  }
});

test("모르는 종류와 모양이 틀린 이벤트는 없는 것이다", () => {
  const wrong = [
    undefined, null, 1, "1", [1, 7, 3], [], [0], [1, 7], [1, 7, 3, 0], [2, 7, 0, 1], [2, 7, 1, 1, 9], [2, 7, 0, 0, 9], [3, 7, 0, 1, 9],
  ].map((value, i) => (i > 4 ? Uint8Array.from(value as number[]) : value));
  for (const value of wrong) assert.equal(readEvent(value), null);
});
