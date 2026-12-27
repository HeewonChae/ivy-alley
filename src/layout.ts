// 화면의 배율과 단(DESIGN.md의 "Scale", "Tiers"). 창의 크기는 기기의 픽셀이다.
import { CELL } from "./sprites.ts";
import { REGULAR, SMALL, VIEW_CELLS } from "./tuning.ts";

export const boardScale = (width: number, height: number) => Math.max(1, Math.round(Math.min(width, height) / (VIEW_CELLS * CELL)));

export function measure(width: number, height: number, dpr: number) {
  const u = Math.max(Math.ceil(dpr), Math.min(boardScale(width, height), Math.floor(width / 320), Math.floor(height / 180)));
  const short = height / u < 270;
  return { u, ...(short || width / u < 360 ? SMALL : REGULAR), notices: short || height > width ? 2 : 3 };
}
