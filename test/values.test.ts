import assert from "node:assert/strict";
import test from "node:test";
import { readHeader, readState, roundByteOf, unwrap, writeHeader, writeState, type Input, type State } from "../src/values.ts";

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

test("판 머리는 쓰고 읽으면 같고, 여는 박자는 받은 때에 가장 가까운 수로 편다", () => {
  assert.deepEqual(readHeader(writeHeader({ number: 65279, opensAt: 65636 }), 65530), { number: 65279, opensAt: 65636 });
  assert.equal(readHeader(new Uint8Array(3), 0), null);
  assert.equal(readHeader("판", 0), null);
});

test("박자는 앞에 받은 박자에 가장 가까운 수로 편다", () => {
  assert.deepEqual([unwrap(65535, 65534), unwrap(0, 65535), unwrap(5, 65536 * 3 - 1), unwrap(65535, 0)], [65535, 65536, 65536 * 3 + 5, -1]);
});

test("판 번호 바이트는 0이 아니고 이웃한 판에서 다르다", () => {
  assert.deepEqual([1, 254, 255, 65279, 0].map(roundByteOf), [2, 255, 1, 255, 1]);
});
