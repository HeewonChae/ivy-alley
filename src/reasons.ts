// 방에 없는 까닭의 글. 까닭의 이름은 Forkomos의 문서(project-setup/multiplayer)에, 글의 뜻은 기획서의 "처음"에 있다.
const OTHER = "지금은 방을 열 수 없어요. 잠시 뒤 다시 해 주세요";
const LOST = "연결이 끊겨 돌아오지 못했어요";
const NO_ROOM = "코드에 맞는 방이 없어요. 코드를 확인해 주세요";
const REFUSED = new Map([
  ["full", "빈자리가 없어요. 잠시 뒤 다시 해 주세요"],
  ["not_found", NO_ROOM],
  // 방의 코드일 수 없는 글을 적었다.
  ["invalid", NO_ROOM],
  ["signed_out", "로그인하면 함께 달릴 수 있어요"],
]);
const CLOSED = new Map([
  ["idle", "오랫동안 아무도 움직이지 않았어요"],
  ["restart", "사이트가 업데이트됐어요"],
  ["signed_out", "로그인이 풀렸어요. 다시 로그인해 주세요"],
  ["replaced", "다른 창이나 기기에서 게임을 열었어요"],
  ["timeout", LOST],
  // 다시 붙는 사이에 방이 사라졌다.
  ["not_found", LOST],
]);

// 있던 방이 없어진 것이 확실한 까닭
const GONE = new Set(["idle", "restart", "not_found"]);

export const refusedText = (reason: string) => REFUSED.get(reason) ?? OTHER;
export const isGone = (reason: string) => GONE.has(reason);
export const closedText = (reason: string) => CLOSED.get(reason) ?? OTHER;
