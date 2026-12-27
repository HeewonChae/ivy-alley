// 화면의 배율과 단(DESIGN.md의 "Scale", "Tiers"), 구경의 아래 띠의 높이, 담 넘기 버튼의 차오름. 창의 크기는 기기의 픽셀이다.
import { JUMP_COOLDOWN_STEPS, type Runner } from "./round.ts";
import { CELL } from "./sprites.ts";
import { REGULAR, SMALL, VIEW_CELLS } from "./tuning.ts";

// 아래의 길이는 모두 u다.
export const LOW_HEIGHT = 24;
export const GAP = 4;
export const ROW = 18;
export const BIG_ROW = 24;

export const boardScale = (width: number, height: number) => Math.max(1, Math.round(Math.min(width, height) / (VIEW_CELLS * CELL)));

export function measure(width: number, height: number, dpr: number) {
  const u = Math.max(Math.ceil(dpr), Math.min(boardScale(width, height), Math.floor(width / 320), Math.floor(height / 180)));
  const short = height / u < 270;
  return { u, ...(short || width / u < 360 ? SMALL : REGULAR), notices: short || height > width ? 2 : 3, short, stack: width / u < 480 };
}

// 글이 든 판의 위아래 여백
export const textPad = (short: boolean) => (short ? { top: 7, bottom: 7 } : { top: 9, bottom: 8 });

// 구경의 아래 띠가 창의 아래 끝에서 차지하는 높이. fresh면 방금 탈락해 "탈락"이 보인다.
export function bandHeight({ EDGE, short, stack }: Pick<ReturnType<typeof measure>, "EDGE" | "short" | "stack">, fresh: boolean) {
  const { top, bottom } = textPad(short);
  const rows = short ? ROW : 2 * ROW;
  if (fresh) return EDGE + top + BIG_ROW + rows + bottom;
  const panel = short ? LOW_HEIGHT : top + rows + bottom;
  return EDGE + (stack ? 2 * panel + GAP : panel);
}

// 담 넘기가 다시 찬 만큼(0~1). 넘은 걸음에 비어 있고, 다시 넘을 수 있는 걸음에 다 찬다. since는 마지막 걸음에서 더 간 만큼이다.
export function jumpFilled({ cooldown, rank }: Pick<Runner, "cooldown" | "rank">, since: number) {
  if (cooldown === 0) return 1;
  const between = rank === null ? Math.min(Math.max(since, 0), 1) : 0;
  return (JUMP_COOLDOWN_STEPS - 1 - cooldown + between) / (JUMP_COOLDOWN_STEPS - 1);
}
