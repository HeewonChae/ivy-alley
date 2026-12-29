import assert from "node:assert/strict";
import test from "node:test";
import { closedText, refusedText } from "../src/reasons.ts";

const CLOSED = "지금은 방을 열 수 없어요. 잠시 뒤 다시 해 주세요";
const LOST = "연결이 끊겨 돌아오지 못했어요";
// Forkomos의 문서(project-setup/multiplayer)의 "When something fails"에 적힌 까닭 모두
const REFUSED: Record<string, string> = {
  not_found: "코드에 맞는 방이 없어요. 코드를 확인해 주세요", full: "빈자리가 없어요. 잠시 뒤 다시 해 주세요", locked: CLOSED, kicked: CLOSED, too_many_rooms: CLOSED, busy: CLOSED, rate_limited: CLOSED, invalid: "코드에 맞는 방이 없어요. 코드를 확인해 주세요",
  in_room: CLOSED, signed_out: "로그인하면 함께 달릴 수 있어요", suspended: CLOSED, blocked: CLOSED, unavailable: CLOSED, off: CLOSED,
};
const LEFT: Record<string, string> = {
  idle: "오랫동안 아무도 움직이지 않았어요", restart: "사이트가 업데이트됐어요", kicked: CLOSED, timeout: LOST, replaced: "다른 창이나 기기에서 게임을 열었어요", not_found: LOST,
  blocked: CLOSED, violation: CLOSED, signed_out: "로그인이 풀렸어요. 다시 로그인해 주세요", suspended: CLOSED, unavailable: CLOSED,
};

test("방에 들어갈 수 없는 까닭마다 우리말 한 줄이 있다", () => {
  for (const [reason, text] of Object.entries(REFUSED)) assert.equal(refusedText(reason), text, reason);
});

test("방이 닫힌 까닭마다 우리말 한 줄이 있다", () => {
  for (const [reason, text] of Object.entries(LEFT)) assert.equal(closedText(reason), text, reason);
});

test("모르는 까닭에도 한 줄이 있다", () => {
  for (const reason of ["", "처음 보는 까닭", "constructor"]) assert.deepEqual([refusedText(reason), closedText(reason)], [CLOSED, CLOSED]);
});
