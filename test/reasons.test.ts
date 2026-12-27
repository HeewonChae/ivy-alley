import assert from "node:assert/strict";
import test from "node:test";
import { closedText, refusedText } from "../src/reasons.ts";

const CLOSED = "지금 방을 쓸 수 없다";
// Forkomos의 문서(project-setup/multiplayer)의 "When something fails"에 적힌 까닭 모두
const REFUSED: Record<string, string> = {
  not_found: "없는 코드다", full: "가득 찼다", locked: CLOSED, kicked: CLOSED, too_many_rooms: CLOSED, busy: CLOSED, rate_limited: CLOSED, invalid: CLOSED,
  in_room: CLOSED, signed_out: "로그인이 필요하다", suspended: CLOSED, blocked: CLOSED, unavailable: CLOSED, off: CLOSED,
};
const LEFT: Record<string, string> = {
  idle: "오래 조용했다", restart: "사이트가 새로 올라왔다", kicked: CLOSED, timeout: "다시 붙지 못했다", replaced: "다른 곳에서 들어왔다", not_found: "다시 붙지 못했다",
  blocked: CLOSED, violation: CLOSED, signed_out: "로그인이 필요하다", suspended: CLOSED, unavailable: CLOSED,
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
