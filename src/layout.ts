// 화면의 배율과 단(DESIGN.md의 "Scale", "Tiers"), 담 넘기 버튼의 차오름. 창의 크기는 기기의 픽셀이다.
import { JUMP_COOLDOWN_STEPS, type Runner } from "./round.ts";
import { CELL } from "./sprites.ts";
import { REGULAR, RUNNERS, SMALL, VIEW_CELLS } from "./tuning.ts";

export const boardScale = (width: number, height: number) => Math.max(1, Math.round(Math.min(width, height) / (VIEW_CELLS * CELL)));

export function measure(width: number, height: number, dpr: number) {
  const u = Math.max(Math.ceil(dpr), Math.min(boardScale(width, height), Math.floor(width / 320), Math.floor(height / 180)));
  const short = height / u < 270;
  return { u, ...(short || width / u < 360 ? SMALL : REGULAR), notices: short || height > width ? 2 : 3, short };
}

// 결과의 판(DESIGN.md의 "Result"). 길이는 u다. least는 그 배치를 쓰는 가장 낮은 줄이고, 그 뒤의 셋은 줄마다의 위 끝, 나머지는 등수의 줄 아래에 차례로 놓이는 높이다.
const RESULT = {
  regular: { least: 24, first: 9, second: 37, rows: 58, space: 5, mine: 16, gap: 3, last: 14, foot: 8 },
  tight: { least: 17, first: 7, second: 32, rows: 52, space: 4, mine: 16, gap: 1, last: 14, foot: 7 },
  line: { least: 0, first: 7, second: 7, rows: 25, space: 2, mine: 0, gap: 0, last: 14, foot: 6 },
};
const RESULT_WIDTH = 300;
const ROW_HEIGHT = { least: 17, most: 24 };
// 소리 버튼이 창의 오른쪽과 위에서 차지하는 만큼
const TOOL = 40;

// x, y와 winner(1등과 머리 위의 연승의 가운데가 놓일 자리)는 기기의 픽셀이고 나머지는 u다. mine이 거짓이면 내 결과의 줄이 없다. lines는 등수의 줄 수다.
export function placeResult(width: number, height: number, dpr: number, mine: boolean, lines = RUNNERS) {
  const { u } = measure(width, height, dpr);
  const cell = (CELL * boardScale(width, height)) / u;
  const wide = width / u;
  const high = height / u;
  const strip = (49 * cell) / 24 + 25;
  const beside = wide >= Math.max(RESULT_WIDTH + 4 * cell, 384);
  const fixedOf = ({ rows, space, mine, gap, last, foot }: typeof RESULT.regular) => rows + space + mine + gap + last + foot;
  const fits = (each: typeof RESULT.regular, room: number) => room >= fixedOf(each) + lines * each.least;
  const under = !beside && fits(RESULT.tight, high - 2 * strip);
  const room = high - 2 * (under ? strip : 8);
  const kind = fits(RESULT.regular, room) ? "regular" : fits(RESULT.tight, room) ? "tight" : "line";
  const { first, second, rows, space, mine: line, gap, last: lastLine, foot } = RESULT[kind];
  const row = Math.min(Math.max(Math.floor((room - fixedOf(RESULT[kind])) / lines), ROW_HEIGHT.least), ROW_HEIGHT.most);
  const mineAt = rows + lines * row + space;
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

const TEXT_ROW = 18;
// 판 안의 버튼과 칸의 높이
export const CONTROL = 44;

// 여는 화면과 비밀방 대기(DESIGN.md의 "Home", "Private room lobby"). 길이는 u다. gap은 판과 그 위의 것 사이, space는 판 안의 줄 사이, apart는 까닭의 글과 버튼의 사이, rows는 여는 화면에서 시작 버튼 아래의 줄 수고, side와 begin은 대기의 옆 여백과 "시작"의 높이다.
const CARD = {
  regular: { pad: 11, button: 52, gap: 12, space: 6, apart: 8, rows: 2, side: 11, begin: 52 },
  tight: { pad: 7, button: 46, gap: 6, space: 4, apart: 4, rows: 1, side: 9, begin: 44 },
};
const LOGO = 72;
// 로고와 그 아래의 조작 한 줄 사이
const CONTROLS_GAP = 12;
// 로고 대신 글로 쓴 제목의 줄. 옆의 조작은 두 줄이다.
const TITLE = { least: 24, most: 2 * TEXT_ROW };
// 판의 폭. words는 제목을 글로 쓰는 창이고, home은 까닭의 글이 모두 한 줄에 들어가는 폭이다.
const WIDTH = { home: 252, lobby: 340, words: 420, typing: 316 };
// 까닭의 글: 제목, 사이, 까닭, 다음에 할 일
const REASON = 64;
const LOGO_DOWN = 0.45;
const CODE_HEIGHT = 36;

// centre(모두의 가로 가운데), brand(로고의 위 끝, words면 제목의 가운데), controls(조작의 가운데), top(판의 위 끝), raised(까닭이 조작을 감춘 동안의 판의 위 끝)와 판마다의 x, y는 기기의 픽셀이고, 나머지는 u다.
// inset은 창의 안전 영역이다(기기의 픽셀). rooms는 비밀방과 코드가 있는가다.
export function placeOpening(width: number, height: number, dpr: number, inset: Inset, rooms: boolean) {
  const { u, EDGE } = measure(width, height, dpr);
  const left = inset.left / u + EDGE;
  const top = inset.top / u + EDGE;
  const wide = width / u - left - inset.right / u - EDGE;
  const high = height / u - top - inset.bottom / u - EDGE;
  const cardOf = ({ pad, button, space, rows }: typeof CARD.regular) => 2 * pad + button + rows * (space + CONTROL);
  const fits = (size: typeof CARD.regular) => high >= LOGO + size.gap + cardOf(size) + REASON + size.apart;
  const tight = !fits(CARD.regular);
  const words = tight && !fits(CARD.tight);
  const size = CARD[tight ? "tight" : "regular"];
  const { pad, button, gap, space, apart, side, begin } = size;
  const card = cardOf(rooms ? size : { ...size, rows: 0 });
  const title = words ? Math.max(Math.min(high - gap - card - REASON - apart, TITLE.most), TITLE.least) : LOGO;
  const below = title + (words ? 0 : CONTROLS_GAP + TEXT_ROW);
  const y = top + Math.max(Math.min((high - below - gap - card) * LOGO_DOWN, high - title - gap - card - REASON - apart), 0);
  const px = (length: number) => Math.round(length * u);
  const across = (most: number) => {
    const w = Math.min(most, Math.floor(wide));
    return { x: px(left + (wide - w) / 2), w };
  };
  // 대기의 판. 낮으면 코드와 링크가 한 줄이다.
  const second = pad + TEXT_ROW + space;
  const link = tight ? second : second + CODE_HEIGHT + space;
  const foot = link + CONTROL + space;
  return {
    tight, words, pad, button, space, apart,
    centre: px(left + wide / 2),
    brand: px(words ? y + title / 2 : y),
    controls: px(y + (words ? title / 2 : below - TEXT_ROW / 2)),
    top: px(y + below + gap),
    raised: px(y + title + gap),
    home: across(words ? WIDTH.words : WIDTH.home),
    typing: { ...across(WIDTH.typing), y: px(top) },
    lobby: {
      ...across(words ? WIDTH.words : WIDTH.lobby), side, start: begin, link, foot,
      h: foot + begin + pad,
      head: pad + TEXT_ROW / 2,
      code: { y: tight ? second + (CONTROL - CODE_HEIGHT) / 2 : second, h: CODE_HEIGHT },
    },
  };
}

// 담 넘기가 다시 찬 만큼(0~1). 넘은 걸음에 비어 있고, 다시 넘을 수 있는 걸음에 다 찬다. since는 마지막 걸음에서 더 간 만큼이다.
export function jumpFilled({ cooldown, rank }: Pick<Runner, "cooldown" | "rank">, since: number) {
  if (cooldown === 0) return 1;
  const between = rank === null ? Math.min(Math.max(since, 0), 1) : 0;
  return (JUMP_COOLDOWN_STEPS - 1 - cooldown + between) / (JUMP_COOLDOWN_STEPS - 1);
}
