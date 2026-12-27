// 방에 없는 까닭의 글. 까닭의 이름은 Forkomos의 문서(project-setup/multiplayer)에, 글의 뜻은 기획서의 "처음"에 있다.
const TEXTS = new Map([
  ["full", "가득 찼다"],
  ["not_found", "없는 코드다"],
  ["idle", "오래 조용했다"],
  ["restart", "사이트가 새로 올라왔다"],
  ["signed_out", "로그인이 필요하다"],
  ["replaced", "다른 곳에서 들어왔다"],
  ["timeout", "다시 붙지 못했다"],
]);

export const refusedText = (reason: string) => TEXTS.get(reason) ?? "지금 방을 쓸 수 없다";
// 있던 방이 없다는 것은 다시 붙는 사이에 방이 사라진 것이다.
export const closedText = (reason: string) => refusedText(reason === "not_found" ? "timeout" : reason);
