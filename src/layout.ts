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

// 사이트의 전체 화면 버튼이 창의 오른쪽 아래에서 차지하는 만큼(기기의 픽셀)
export const siteCorner = (dpr: number) => Math.ceil(52 * dpr);

type Inset = { left: number; top: number; right: number; bottom: number };

// 안전 영역과 창 끝의 여백을 뺀 자리(u). inset은 창의 안전 영역이다(기기의 픽셀).
function inside(width: number, height: number, dpr: number, inset: Inset) {
  const { u, EDGE, short } = measure(width, height, dpr);
  const left = inset.left / u + EDGE;
  const top = inset.top / u + EDGE;
  return { u, EDGE, short, left, top, wide: width / u - left - inset.right / u - EDGE, high: height / u - top - inset.bottom / u - EDGE };
}

const TEXT_ROW = 18;
// 판 안의 버튼과 칸의 높이
export const CONTROL = 44;

// 여는 화면(DESIGN.md의 "Home"). 길이는 u고, gap은 로고와 아래의 판 사이, space는 판 안의 줄 사이다.
const HOME = {
  regular: { pad: 11, button: 52, gap: 12, space: 6, most: 244 },
  tight: { pad: 7, button: 46, gap: 6, space: 4, most: 420 },
};
const LOGO = { width: 192, height: 72 };
const LOGO_BESIDE_GAP = 24;
const LOGO_BESIDE_LEAST = 480;
// 로고와 그 아래의 조작 한 줄 사이
const CONTROLS_GAP = 12;
const TIGHT_BELOW = 400;
// 로고 대신 글로 쓴 제목의 줄. 옆의 조작은 두 줄이다.
const TITLE = { least: 24, most: 2 * TEXT_ROW };
// 코드를 쓰는 동안의 판의 폭
const TYPING_MOST = 316;
// 까닭을 담은 가장 높은 판의 글: 제목, 사이, 두 줄의 까닭, 다음에 할 일, 사이. 넓은 판에서는 까닭이 한 줄이다.
const REASON = { short: 72, long: 90, wide: 252 };
const LOGO_DOWN = 0.45;

// 자리는 기기의 픽셀, 나머지는 u다. 로고는 판의 높이가 바뀌어도 그대로다. rooms는 비밀방과 코드가 있는가다.
// centre는 로고와 조작의 가운데(가로), brand는 로고의 위 끝(tight면 제목의 가운데), controls는 조작 한 줄의 가운데다.
export function placeHome(width: number, height: number, dpr: number, inset: Inset, rooms: boolean) {
  const { u, EDGE, short, left, top, wide, high } = inside(width, height, dpr, inset);
  const narrow = wide + 2 * EDGE < LOGO_BESIDE_LEAST;
  const tight = short || (narrow && height / u < TIGHT_BELOW);
  const { pad, button, gap, space, most } = HOME[tight ? "tight" : "regular"];
  const beside = !tight && !narrow && height <= width;
  const w = Math.min(most, Math.floor(beside ? wide - LOGO.width - LOGO_BESIDE_GAP : wide));
  const px = (length: number) => Math.round(length * u);
  const across = (part: number) => px(left + (wide - part) / 2);
  const typing = { x: across(Math.min(TYPING_MOST, Math.floor(wide))), y: px(top), w: Math.min(TYPING_MOST, Math.floor(wide)) };
  const common = { tight, w, pad, button, space, typing };
  const logoHigh = LOGO.height + CONTROLS_GAP + TEXT_ROW;
  if (beside) {
    const x = left + (wide - LOGO.width - LOGO_BESIDE_GAP - w) / 2;
    const middle = (h: number) => px(top + (high - h) / 2);
    const brand = middle(logoHigh);
    return { ...common, centre: px(x + LOGO.width / 2), brand, controls: brand + px(logoHigh - TEXT_ROW / 2), x: px(x + LOGO.width + LOGO_BESIDE_GAP), top: middle };
  }
  const least = 2 * pad + button + (rooms ? (tight ? 1 : 2) * (space + CONTROL) : 0);
  const tallest = least + (w < REASON.wide ? REASON.long : REASON.short);
  const title = Math.max(Math.min(high - gap - tallest, TITLE.most), TITLE.least);
  const above = (tight ? title : logoHigh) + gap;
  const y = top + Math.max(Math.min((high - above - least) * LOGO_DOWN, high - above - tallest), 0);
  const brand = px(tight ? y + title / 2 : y);
  return { ...common, centre: px(left + wide / 2), brand, controls: tight ? brand : brand + px(logoHigh - TEXT_ROW / 2), x: across(w), top: (_h: number) => px(y + above) };
}

// 비밀방의 대기(DESIGN.md의 "Private room lobby"). 길이는 u고, side는 판의 옆 끝에서 안의 것까지다.
const LOBBY = {
  regular: { pad: 11, side: 11, space: 6, start: 52, most: 300 },
  short: { pad: 7, side: 9, space: 4, start: 44, most: 420 },
};
const CODE_HEIGHT = 36;
const LOBBY_GAP = 8;

// x, y와 controls(조작 한 줄의 가운데의 높이), left(그 줄의 왼쪽 끝. 가운데에 두면 null)는 기기의 픽셀이고, 나머지는 판의 위 끝에서 잰 u다.
export function placeLobby(width: number, height: number, dpr: number, inset: Inset) {
  const { u, short, left, top, wide, high } = inside(width, height, dpr, inset);
  const { pad, side, space, start, most } = LOBBY[short ? "short" : "regular"];
  const w = Math.min(most, Math.floor(wide));
  const second = pad + TEXT_ROW + space;
  const link = short ? second : second + CODE_HEIGHT + space;
  const foot = link + CONTROL + space;
  const h = foot + start + pad;
  // 낮은 창에서는 아래의 버튼이 사이트의 버튼에 닿지 않게 올린다.
  const lowest = (height - siteCorner(dpr)) / u - (TEXT_ROW + LOBBY_GAP + foot + start);
  const centred = top + (high - h - LOBBY_GAP - TEXT_ROW) / 2;
  const y = short ? Math.max(Math.min(centred, lowest), top) : centred;
  const px = (length: number) => Math.round(length * u);
  return {
    short, w, h, side, start, foot, link,
    head: pad + TEXT_ROW / 2,
    code: { y: short ? second + (CONTROL - CODE_HEIGHT) / 2 : second, h: CODE_HEIGHT },
    x: px(left + (wide - w) / 2),
    y: px(y + (short ? TEXT_ROW + LOBBY_GAP : 0)),
    centre: px(left + wide / 2),
    left: short ? px(left) : null,
    controls: px(y + (short ? 0 : h + LOBBY_GAP) + TEXT_ROW / 2),
  };
}

// 담 넘기가 다시 찬 만큼(0~1). 넘은 걸음에 비어 있고, 다시 넘을 수 있는 걸음에 다 찬다. since는 마지막 걸음에서 더 간 만큼이다.
export function jumpFilled({ cooldown, rank }: Pick<Runner, "cooldown" | "rank">, since: number) {
  if (cooldown === 0) return 1;
  const between = rank === null ? Math.min(Math.max(since, 0), 1) : 0;
  return (JUMP_COOLDOWN_STEPS - 1 - cooldown + between) / (JUMP_COOLDOWN_STEPS - 1);
}
