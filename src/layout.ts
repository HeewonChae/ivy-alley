// 화면의 배율과 단(DESIGN.md의 "Scale", "Tiers"), 담 넘기 버튼의 차오름. 창의 크기는 기기의 픽셀이다.
import { JUMP_COOLDOWN_STEPS, type Runner } from "./round.ts";
import { CELL } from "./sprites.ts";
import { REGULAR, SMALL, VIEW_CELLS } from "./tuning.ts";

export const boardScale = (width: number, height: number) => Math.max(1, Math.round(Math.min(width, height) / (VIEW_CELLS * CELL)));

export function measure(width: number, height: number, dpr: number) {
  const u = Math.max(Math.ceil(dpr), Math.min(boardScale(width, height), Math.floor(width / 320), Math.floor(height / 180)));
  const short = height / u < 270;
  return { u, ...(short || width / u < 360 ? SMALL : REGULAR), notices: short || height > width ? 2 : 3, short };
}

// 결과의 판(DESIGN.md의 "Result"). 길이는 u다. 앞의 넷은 그 배치를 쓰는 가장 낮은 자리와 줄마다의 위 끝이고, 뒤는 열 줄 아래에 차례로 놓이는 높이다.
const RESULT = {
  regular: { least: 344, first: 9, second: 37, rows: 58, space: 5, mine: 16, gap: 3, last: 14, foot: 8 },
  tight: { least: 264, first: 7, second: 32, rows: 52, space: 4, mine: 16, gap: 1, last: 14, foot: 7 },
  line: { least: 0, first: 7, second: 7, rows: 25, space: 2, mine: 0, gap: 0, last: 14, foot: 6 },
};
const RESULT_WIDTH = 300;
const RESULT_LINES = 10;
// 소리 버튼이 창의 오른쪽과 위에서 차지하는 만큼
const TOOL = 40;

// x, y와 winner(1등과 머리 위의 연승의 가운데가 놓일 자리)는 기기의 픽셀이고 나머지는 u다. mine이 거짓이면 내 결과의 줄이 없다.
export function placeResult(width: number, height: number, dpr: number, mine: boolean) {
  const { u } = measure(width, height, dpr);
  const cell = (CELL * boardScale(width, height)) / u;
  const wide = width / u;
  const high = height / u;
  const strip = (49 * cell) / 24 + 25;
  const beside = wide >= Math.max(RESULT_WIDTH + 4 * cell, 384);
  const under = !beside && high - 2 * strip >= RESULT.tight.least;
  const room = high - 2 * (under ? strip : 8);
  const kind = room >= RESULT.regular.least ? "regular" : room >= RESULT.tight.least ? "tight" : "line";
  const { first, second, rows, space, mine: line, gap, last: lastLine, foot } = RESULT[kind];
  const fixed = rows + space + line + gap + lastLine + foot;
  const row = Math.min(Math.max(Math.floor((room - fixed) / RESULT_LINES), 17), 24);
  const mineAt = rows + RESULT_LINES * row + space;
  const last = mineAt + (mine ? line + gap : 0);
  const h = last + lastLine + foot;
  const centred = Math.min(RESULT_WIDTH, Math.floor(wide) - 16);
  const besideTool = (high - h) / 2 < TOOL && (wide + centred) / 2 > wide - TOOL;
  const w = besideTool ? Math.min(RESULT_WIDTH, Math.floor(wide) - TOOL - 8) : centred;
  const x = Math.round(besideTool ? width - (TOOL + w) * u : (width - w * u) / 2);
  const y = Math.round((height - h * u) / 2);
  const winner = { x: beside ? (x + w * u + width) / 2 : width / 2, y: under ? (y + h * u + height) / 2 : height / 2 };
  return { kind, x, y, w, h, row, first, second, rows, mine: mineAt, last, winner };
}

// 혼자 하는 판의 도구(DESIGN.md의 "Tools", "Result"). armed는 한 번 누른 동안이고, panelTop은 결과의 판의 위 끝(기기의 픽셀)이다. 결과가 없으면 null이다.
// alone이면 소리 버튼을 감추고 그 자리에 서고, below면 소리 버튼의 아래에 선다.
export function placeSolo(width: number, height: number, dpr: number, armed: boolean, panelTop: number | null) {
  const { u } = measure(width, height, dpr);
  const wide = width / u;
  const beside = panelTop !== null && panelTop / u < TOOL ? (wide - RESULT_WIDTH) / 2 : Infinity;
  const below = beside < 88;
  const alone = armed && !below && (wide < 480 || beside < 109);
  return { below, alone, label: armed ? "한 번 더" : wide < 560 || beside < 150 ? "" : "혼자 하는 중" };
}

// 여는 화면(DESIGN.md의 "Home"). 길이는 u고, gap은 로고와 아래의 판 사이다.
const HOME = {
  regular: { pad: 11, button: 52, gap: 12, most: 244 },
  tight: { pad: 7, button: 46, gap: 6, most: 420 },
};
const LOGO = { width: 192, height: 72 };
const LOGO_BESIDE_GAP = 24;
const LOGO_BESIDE_LEAST = 480;
// 까닭을 담은 가장 높은 판의 글: 제목, 사이, 두 줄의 까닭, 다음에 할 일, 사이. 넓은 판에서는 까닭이 한 줄이다.
const REASON = { short: 72, long: 90, wide: 252 };
const LOGO_DOWN = 0.45;

// inset은 창의 안전 영역이다(기기의 픽셀). 자리는 기기의 픽셀, 나머지는 u다. 로고는 판의 높이가 바뀌어도 그대로다.
export function placeHome(width: number, height: number, dpr: number, inset: { left: number; top: number; right: number; bottom: number }) {
  const { u, EDGE, short } = measure(width, height, dpr);
  const left = inset.left / u + EDGE;
  const top = inset.top / u + EDGE;
  const wide = width / u - left - inset.right / u - EDGE;
  const high = height / u - top - inset.bottom / u - EDGE;
  const { pad, button, gap, most } = HOME[short || (width / u < 480 && height / u < 400) ? "tight" : "regular"];
  const beside = height <= width && wide + 2 * EDGE >= LOGO_BESIDE_LEAST;
  const w = Math.min(most, Math.floor(beside ? wide - LOGO.width - LOGO_BESIDE_GAP : wide));
  const px = (length: number) => Math.round(length * u);
  if (beside) {
    const x = left + (wide - LOGO.width - LOGO_BESIDE_GAP - w) / 2;
    const middle = (h: number) => px(top + (high - h) / 2);
    return { logo: { x: px(x), y: middle(LOGO.height) }, x: px(x + LOGO.width + LOGO_BESIDE_GAP), w, pad, button, top: middle };
  }
  const above = LOGO.height + gap;
  const least = 2 * pad + button;
  const tallest = least + (w < REASON.wide ? REASON.long : REASON.short);
  const y = top + Math.max(Math.min((high - above - least) * LOGO_DOWN, high - above - tallest), 0);
  const across = (part: number) => px(left + (wide - part) / 2);
  return { logo: { x: across(LOGO.width), y: px(y) }, x: across(w), w, pad, button, top: (_h: number) => px(y + above) };
}

// 담 넘기가 다시 찬 만큼(0~1). 넘은 걸음에 비어 있고, 다시 넘을 수 있는 걸음에 다 찬다. since는 마지막 걸음에서 더 간 만큼이다.
export function jumpFilled({ cooldown, rank }: Pick<Runner, "cooldown" | "rank">, since: number) {
  if (cooldown === 0) return 1;
  const between = rank === null ? Math.min(Math.max(since, 0), 1) : 0;
  return (JUMP_COOLDOWN_STEPS - 1 - cooldown + between) / (JUMP_COOLDOWN_STEPS - 1);
}
