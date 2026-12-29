// 판 위에 겹치는 화면(DESIGN.md의 "Home", "Private room lobby", "Play", "Spectate", "Result", "Components"). 요소마다 캔버스를 하나씩 두고, 값이 바뀐 것만 다시 그린다.
import { CONTROL, jumpFilled, measure, placeOpening, placeResult, placeSolo, siteCorner } from "./layout.ts";
import type { News, Notice } from "./news.ts";
import type { Play, Result } from "./path.ts";
import { layer, type Sprite, type Sprites } from "./sprites.ts";
import {
  ACTION, ACTION_DARK, ACTION_DOWN, BAR_TRACK, FIELD, GOOD, INK, LINE, MINE, MUTED, NIGHT, ON_ACTION, ON_SPENT, PAPER, PAPER_SHADE, RESULT_SECONDS, SPENT, STEP_MS,
  TICKS_PER_SECOND, VALUE, WARN,
} from "./tuning.ts";

// 아래의 길이는 모두 u다.
const TEXT = 12;
const BIG = 24;
const BIG_ROW = 24;
// 글의 크기에 대한 비율
const BASELINE = 0.36;
const DIGIT = 0.6416;
const CORNER = 8;
const ICON = 16;
const LOW_HEIGHT = 24;
const GAP = 4;
const ROW = 18;
const PAD_SIDE = 11;
const BAND = 36;
const MAP_PAD = 6;
const ALIVE_HEIGHT = 20;
const ALIVE_BELOW = 14;
const COUNT_GAP = 2;
const RANK_GAP = 6;
// "…"의 점 하나가 늘 때까지의 단
const DOT_STEPS = 6;
const CHIP = { gap: 6, below: 3, height: 18, pad: 5, bounce: 2 };
const NOTICE = { height: 22, gap: 2, every: 20, top: 3, slide: 8, steps: 3 };
const GUIDE = { top: 46, lower: 20 };
const JUMP_SIZE = 64;
const LABEL = { middle: 34 };
const PRESS_DROP = 3;
// 구경의 안내. 버튼은 side×side, 얼굴 판은 face×side, 그 안의 얼굴은 portrait×portrait이고, 그림의 가운데는 버튼의 위 끝에서 middle만큼 아래다.
const SWITCH = { side: 44, face: 52, portrait: 32, icon: 24, middle: 21, sway: 5, swayMs: 500, sways: 3 };
// 도구의 그림은 높이가 side고, 그 가운데에 두고 누르는 넓이는 높이가 target이다. icon은 그림의 위 끝에서 아이콘까지, pad는 그림의 옆 끝에서 안의 것까지다.
const TOOL = { side: 28, target: 44, icon: 5, pad: 6 };
// 여는 화면과 비밀방 대기의 버튼. 글의 가운데를 셈할 때 빼는 아래의 그늘, 옆 끝에서 글까지(side는 "혼자 하기", go는 "들어가기"와 코드 칸)다.
const START = { shade: 3, side: 11, go: 10 };
// 제목의 글과 그 옆의 조작 사이
const TITLE_GAP = 8;
// 비밀방 대기에서 보이는 코드의 글자 사이와 낮은 판에서의 옆 끝, 링크의 옆 끝, "링크 복사"의 폭, 낮은 판에서 코드와 링크 사이
const SHOWN = { letters: 4, code: 4, link: 6, copy: 87, apart: 8 };
// 쓸 수 없는 버튼의 글을 내리는 만큼
const SPENT_DROP = 1;
// 그림을 받지 못했을 때 그림 대신 칠하는 색
const FLAT: Record<string, string> = { panel: PAPER, "button-primary": ACTION, "button-primary-pressed": ACTION_DOWN, "button-disabled": SPENT };
// flame은 불꽃의 오른쪽 끝이다.
const MARK = { height: 16, base: 14, digit: 10, flame: 11 };
// 결과의 줄. 등수의 오른쪽 끝(rank), 얼굴, 이름은 판의 왼쪽 끝에서 재고, 점수의 칸은 숫자 여섯과 한 자를 비운 폭이다. mine은 내 줄의 바탕이 판의 끝에서 떨어진 만큼과 왼쪽 막대의 폭이다.
const LIST = { rank: 32, face: 38, name: 60, score: 7 * DIGIT * TEXT, mine: 3 };
// 결과의 글과 그림 사이
const APART = { icon: 4, streak: 2, face: 6, part: 10, bar: 8 };
const BAR = { height: 6, least: 8 };
const TIME_HEIGHT = 14;

type Words = [text: string, color: string][];
type Pen = CanvasRenderingContext2D;
// 한 줄에 놓는 것. 폭은 기기의 픽셀이고 높이는 u다. middle은 줄의 가운데다.
interface Row { width: number; height: number; write: (g: Pen, left: number, middle: number) => void }
// 방에 없는 까닭. why는 붉게, 다음에 할 일인 next는 보통의 색으로 쓴다. alone이면 "혼자 하기"도 고를 수 있다.
export interface Reason { title: string; why?: string; next: string; alone?: boolean }
// 여는 화면에 보일 것. label은 시작 버튼의 글이고 null이면 판을 감춘다. filled는 그 버튼이 왼쪽부터 찬 만큼(0~1)이고, 다 차야 누를 수 있다. waits면 글 뒤에 "…"이 돈다.
// typing은 코드를 쓰는 중인가다.
export interface Home { label: string | null; filled: number; waits: boolean; reason: Reason | null; typing: boolean }
// 대기하는 비밀방. host는 내가 방장인가, accompanied는 붙어 있는 사람이 나 말고도 있는가, people은 모인 사람의 수다.
export interface Lobby { host: boolean; accompanied: boolean; people: number; capacity: number; code: string; link: string }
// out은 방금 탈락해 안내가 아직 없는 구경, watch는 그 뒤의 구경, over는 결과가 보이는 동안이다.
export type Phase = "run" | "out" | "watch" | "over";
type FrameName = "panel" | "panel-low" | "button" | "button-pressed" | "button-primary" | "button-primary-pressed" | "button-disabled" | "field";
const spectating = (phase: Phase) => phase === "out" || phase === "watch";

const byId = (id: string) => document.getElementById(id)!;
const canvasOf = (id: string) => byId(id) as HTMLCanvasElement;
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
const keys = matchMedia("(hover: hover) and (pointer: fine)");
const ruler = layer();
// 탈락하지 않고 구경하는 까닭
export const whyText = (cameBack: boolean) => `${cameBack ? "끊겼다 돌아왔어요" : "판이 도는 중에 들어왔어요"}. 다음 판부터 함께 달려요`;
export const controlsText = () => (keys.matches ? "방향키로 꺾고, 스페이스로 담을 넘어요" : "밀어서 꺾고, 버튼으로 담을 넘어요");

const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);

// 글 한 줄. 캔버스에는 숫자의 폭을 같게 하는 설정이 없어 숫자는 한 자씩 놓는다. edge는 글자의 바깥으로 1u 두르는 테두리의 색이다.
function line(words: Words, u: number, size = TEXT, edge = ""): Row {
  const font = `600 ${size * u}px Pretendard, system-ui, sans-serif`;
  // WebKit은 같은 font를 다시 넣으면 넘겨, 글꼴을 받기 전의 폭으로 잰다. 다른 것을 거쳐 넣는다.
  ruler.font = "1px serif";
  ruler.font = font;
  let width = 0;
  const pieces = words.flatMap(([text, color]) => text.match(/\d|\D+/g)!.map((piece) => {
    const own = ruler.measureText(piece).width;
    const room = /\d/.test(piece) ? DIGIT * size * u : own;
    width += room;
    return { piece, color, x: width - (room + own) / 2 };
  }));
  const write = (g: Pen, left: number, middle: number) => {
    g.font = font;
    const base = Math.round(middle + BASELINE * size * u);
    // 1u가 1픽셀이면 strokeText는 테두리를 반쯤만 칠한다. 그래서 여덟 쪽으로 1u씩 옮겨 깐다.
    g.fillStyle = edge;
    for (const [across, down] of edge ? AROUND : []) {
      for (const { piece, x } of pieces) g.fillText(piece, Math.round(left) + x + Math.round(across * u), base + Math.round(down * u));
    }
    for (const { piece, color, x } of pieces) {
      g.fillStyle = color;
      g.fillText(piece, Math.round(left) + x, base);
    }
  };
  return { width, height: size === BIG ? BIG_ROW : ROW, write };
}

// 옆으로 gap(기기의 픽셀)씩 띄워 한 줄로 잇는다.
function joined(parts: Row[], gap: number): Row {
  const width = parts.reduce((sum, part) => sum + part.width, gap * (parts.length - 1));
  const write = (g: Pen, left: number, middle: number) => {
    for (const part of parts) {
      part.write(g, left, middle);
      left += part.width + gap;
    }
  };
  return { width, height: ROW, write };
}

// room(기기의 픽셀)보다 긴 이름은 끝을 "…"로 자른다.
function shortened(name: string, color: string, room: number, u: number): Row | null {
  if (name === "") return null;
  const letters = [...name];
  let row = line([[name, color]], u);
  while (row.width > room && letters.pop()) row = line([[`${letters.join("")}…`, color]], u);
  return row;
}

// 네 귀퉁이의 1u를 비운 네모
function plate(g: Pen, w: number, h: number, u: number, color: string) {
  g.fillStyle = color;
  g.fillRect(u, 0, (w - 2) * u, h * u);
  g.fillRect(0, u, w * u, (h - 2) * u);
}

// 기와가 잘리지 않는 폭
const lowPanelWidth = (text: number) => Math.ceil((text + 12) / 8) * 8 + 4;

export class Hud {
  readonly map = canvasOf("map").getContext("2d")!;
  // 1u의 기기 픽셀
  u = 1;
  // 위쪽 띠의 아래 끝(기기의 픽셀)
  band = 0;
  private readonly art: Sprites;
  private readonly slips = new Map<Notice, HTMLCanvasElement>();
  private readonly marks = new Map<number, HTMLCanvasElement>();
  private readonly jump = byId("jump");
  private readonly sound = byId("sound");
  private readonly solo = byId("solo");
  private readonly start = byId("start") as HTMLButtonElement;
  private readonly alone = byId("alone") as HTMLButtonElement;
  private readonly make = byId("make") as HTMLButtonElement;
  private readonly toCode = byId("to-code") as HTMLButtonElement;
  private readonly code = byId("code") as HTMLInputElement;
  private readonly go = byId("go") as HTMLButtonElement;
  private readonly copy = byId("copy") as HTMLButtonElement;
  private readonly ai = byId("ai") as HTMLButtonElement;
  private readonly begin = byId("begin") as HTMLButtonElement;
  // 비밀방과 코드가 있는가
  private readonly rooms: boolean;
  private readonly switches = [
    { button: byId("prev"), toward: -1, icon: "icon-prev", key: "←" },
    { button: byId("next"), toward: 1, icon: "icon-next", key: "→" },
  ];
  // 요소마다 마지막으로 그린 값
  private readonly drawn = new Map<HTMLElement, string>();
  // 손가락마다 누르고 있는 버튼
  private readonly presses = new Map<number, HTMLElement>();
  private stripWidth = 0;
  // 한 번 누르기 전의 혼자 하는 중의 왼쪽 끝(기기의 픽셀)
  private soloLeft = 0;
  private chip = "";
  // 조작 안내의 자리를 고른 판과, 위에 두는가
  private guided: Play | null = null;
  private guideOnTop = false;
  private width = 0;
  private height = 0;
  private inset = { left: 0, top: 0, right: 0, bottom: 0 };
  private tier = measure(1, 1, 1);
  private resultDrawn: Result | null = null;
  private opening = placeOpening(1, 1, 1, this.inset, false);

  constructor(art: Sprites, rooms: boolean) {
    this.art = art;
    this.rooms = rooms;
    const { jump, sound, solo, start, alone, make, toCode, go, copy, ai, begin } = this;
    for (const button of [jump, sound, solo, start, alone, make, toCode, go, copy, ai, begin, ...this.switches.map(({ button }) => button)]) {
      button.addEventListener("pointerdown", (e) => this.presses.set(e.pointerId, button));
    }
    for (const name of ["pointerup", "pointercancel"] as const) window.addEventListener(name, (e) => this.presses.delete(e.pointerId));
  }

  // 왼쪽 열과 오른쪽 열 가운데 넓은 쪽이 창의 끝에서 차지하는 폭(기기의 픽셀). 감춘 버튼은 치지 않는다.
  get column() {
    const { inset, tier: { EDGE, MAP, JUMP_PAD }, u } = this;
    return Math.max(inset.left + (EDGE + MAP) * u, this.jump.hidden ? 0 : inset.right + (EDGE + JUMP_SIZE + 2 * JUMP_PAD) * u);
  }

  // 구경의 안내와, explained면 그 위의 까닭까지 창의 아래 끝에서 차지하는 높이(기기의 픽셀)
  bandBelow(phase: Phase, explained: boolean) {
    return phase === "watch" ? this.inset.bottom + (this.tier.EDGE + SWITCH.side + (explained ? GAP + LOW_HEIGHT : 0)) * this.u : 0;
  }

  // 결과에서 1등과 머리 위의 연승의 가운데가 놓일 자리(기기의 픽셀). ran은 내가 그 판을 뛰었는가고, lines는 뛴 수다.
  winnerAt(ran: boolean, lines: number) {
    return this.placeOf(ran, lines).winner;
  }

  private placeOf(ran: boolean, lines?: number) {
    return placeResult(this.width, this.height, devicePixelRatio, ran, lines);
  }

  // 창의 크기(기기의 픽셀)나 DPR이 바뀌면 Board가 부른다.
  fit(width: number, height: number) {
    const safe = getComputedStyle(document.body);
    const inset = (side: "Left" | "Top" | "Right" | "Bottom") => Math.round(parseFloat(safe[`padding${side}`]) * devicePixelRatio);
    this.width = width;
    this.height = height;
    this.inset = { left: inset("Left"), top: inset("Top"), right: inset("Right"), bottom: inset("Bottom") };
    this.tier = measure(width, height, devicePixelRatio);
    this.opening = placeOpening(width, height, devicePixelRatio, this.inset, this.rooms);
    const { EDGE, MAP, JUMP_PAD } = this.tier;
    const u = this.u = this.tier.u;
    this.band = this.inset.top + BAND * u;
    this.art.fit(u);
    this.drawn.clear();
    this.marks.clear();
    this.soloLeft = width;
    const left = this.inset.left + EDGE * u;
    const top = this.inset.top + EDGE * u;
    this.size(this.map.canvas, left + MAP_PAD * u, top + MAP_PAD * u, (MAP - 2 * MAP_PAD) * u, (MAP - 2 * MAP_PAD) * u);
    const target = (JUMP_SIZE + 2 * JUMP_PAD) * u;
    const below = Math.max(this.inset.bottom + EDGE * u, siteCorner(devicePixelRatio));
    this.put(this.jump, this.width - this.inset.right - EDGE * u - target, this.height - below - target, target, target);
    this.size(canvasOf("jump-face"), JUMP_PAD * u, JUMP_PAD * u, JUMP_SIZE * u, JUMP_SIZE * u);
    const middle = Math.round(this.width / 2);
    for (const { button, toward } of this.switches) {
      const x = middle + (toward * (SWITCH.face / 2 + GAP) - (toward < 0 ? SWITCH.side : 0)) * u;
      this.put(button, x, this.height - this.bandBelow("watch", false), SWITCH.side * u, SWITCH.side * u);
      this.size(button.firstElementChild as HTMLCanvasElement, 0, 0, SWITCH.side * u, SWITCH.side * u);
    }
    const tool = TOOL.target * u;
    this.put(this.sound, this.width - this.inset.right - tool, this.inset.top, tool, tool);
    const around = ((TOOL.target - TOOL.side) / 2) * u;
    this.size(this.sound.firstElementChild as HTMLCanvasElement, around, around, TOOL.side * u, TOOL.side * u);
    document.body.style.setProperty("--u", this.css(u));
  }

  // 판이 있을 때 프레임마다 부른다. followed는 따라가는 쪽의 생김새 번호, why는 구경하는 까닭, at은 화면의 걸음, countdown은 출발까지 남은 초, height는 창에서 따라가는 쪽의 가운데의 높이다.
  draw(play: Play, news: News, phase: Phase, followed: number, why: string | null, at: number, countdown: number, height: number) {
    const { me } = play;
    const waiting = play.aheadSteps === 0;
    const { length } = play.firm.round.runners;
    this.drawPanel(news.alive, length, phase, me !== null);
    this.drawStrip(phase, me && me.rank, news.score, waiting ? `출발 ${countdown}` : news.gain > 0 ? `+${news.gain}` : "");
    this.drawNotices(news.notices, length, phase, me !== null);
    this.drawFollow(followed, phase);
    this.drawWhy(why);
    this.drawGuide(play, phase === "run" && waiting, height);
    if (me) this.drawJump(Math.floor(JUMP_SIZE * jumpFilled(play.ahead.runners[me.id]!, at - play.aheadSteps)));
  }

  // 로고와 그 아래의 조작. 낮은 창에서는 로고 대신 제목을 글로 쓰고 조작을 그 옆에 두 줄로 둔다. 까닭이 보이는 동안에는 조작을 감춘다.
  drawBrand({ label, reason, typing }: Home) {
    const { u, opening: { words, centre, brand, controls } } = this;
    const logo = canvasOf("logo");
    const how = canvasOf("how");
    logo.hidden = typing;
    how.hidden = typing || label === null || reason !== null;
    const text = controlsText();
    // 받는 동안의 글은 기기의 글꼴이라 버튼의 글이 바뀔 때 다시 쓴다.
    if (this.same(logo, `${label} ${text}`)) return;
    const rows = (words ? text.replace(", ", ",\n") : text).split("\n").map((part) => line([[part, ON_ACTION]], u));
    const wide = Math.ceil(Math.max(...rows.map(({ width }) => width)));
    let left = Math.round(centre - wide / 2);
    if (words) {
      const title = line([["담쟁이 골목", ON_ACTION]], u, BIG);
      const beside = Math.ceil(title.width) + TITLE_GAP * u;
      left = Math.round(centre - (beside + wide) / 2);
      this.size(logo, left, brand - (BIG_ROW / 2) * u, Math.ceil(title.width), BIG_ROW * u);
      title.write(logo.getContext("2d")!, 0, (BIG_ROW / 2) * u);
      left += beside;
    } else {
      const { image } = this.art.named("logo");
      this.size(logo, centre - image.width / 2, brand, image.width, image.height);
      logo.getContext("2d")!.drawImage(image, 0, 0);
    }
    const high = rows.length * ROW * u;
    this.size(how, left, controls - high / 2, wide, high);
    rows.forEach(({ write }, i) => write(how.getContext("2d")!, 0, (i + 0.5) * ROW * u));
  }

  // 여는 화면의 판과 버튼. 코드를 쓰는 동안에는 코드의 줄만 남아 창의 맨 위로 간다.
  drawHome({ label, filled, waits, reason, typing }: Home, now: number) {
    const { start, alone, make, toCode, code, go, rooms, u, opening: { tight, pad, button, space, apart, top, raised, home: { x, w }, typing: row } } = this;
    const card = canvasOf("home");
    card.hidden = label === null;
    start.hidden = card.hidden || typing;
    alone.hidden = start.hidden || !reason?.alone;
    make.hidden = start.hidden || !rooms;
    toCode.hidden = make.hidden || !tight;
    byId("codes").hidden = card.hidden || !rooms || (tight && !typing);
    start.disabled = filled < 1;
    // 그림을 받지 못했을 때는 다시 받는 것뿐이다.
    make.disabled = toCode.disabled = code.disabled = go.disabled = start.disabled || (reason !== null && !reason.alone);
    const inner = w - 2 * pad;
    const other = line([["혼자 하기", INK]], u);
    const side = alone.hidden ? 0 : Math.ceil(other.width / u) + 2 * START.side;
    const long = inner - (alone.hidden ? 0 : side + GAP);
    const green = Math.floor(long * filled);
    const dots = waits ? this.dotsAt(now) : 0;
    const pressed = [start, alone, make, toCode, go].map((each) => this.pressing(each));
    if (label === null || this.same(card, `${label} ${dots} ${green} ${pressed} ${reason?.title} ${reason?.why} ${typing} ${code.value === ""}`)) return;
    if (typing) {
      this.panel(card, "panel", row.x, row.y, row.w, CONTROL + 2 * pad);
      return this.drawCode(row.x + pad * u, row.y + pad * u, row.w - 2 * pad);
    }
    start.setAttribute("aria-label", label);
    const rows = reason ? [...(reason.why ? [line([[reason.why, WARN]], u)] : []), line([[reason.next, INK]], u)] : [];
    const above = pad + (reason ? BIG_ROW + GAP + rows.length * ROW + apart : 0);
    const under = above + button + space;
    const h = (rooms ? under + CONTROL + (tight ? 0 : space + CONTROL) : above + button) + pad;
    const y = reason ? raised : top;
    const g = this.panel(card, "panel", x, y, w, h);
    if (reason) {
      const title = line([[reason.title, INK]], u, BIG);
      title.write(g, (w * u - title.width) / 2, (pad + BIG_ROW / 2) * u);
      rows.forEach(({ width, write }, i) => write(g, (w * u - width) / 2, (pad + BIG_ROW + GAP + (i + 0.5) * ROW) * u));
    }
    const left = x + pad * u;
    this.drawPrimary(start, left, y + above * u, long, button, green, (color) => (waits ? this.dotted(label, color, dots) : line([[label, color]], u, BIG)));
    if (!alone.hidden) this.drawButton(alone, left + (long + GAP) * u, y + above * u, side, button, () => other);
    if (!rooms) return;
    const last = this.clear(left, y + (h - pad) * u, inner);
    const half = tight ? Math.floor((last - GAP) / 2) : inner;
    this.drawButton(make, left, y + under * u, half, CONTROL, (color) => line([["비밀방 만들기", color]], u));
    if (tight) this.drawButton(toCode, left + (last - half) * u, y + under * u, half, CONTROL, (color) => line([["코드로 들어가기", color]], u));
    else this.drawCode(left, y + (under + CONTROL + space) * u, last);
  }

  // 폭이 w(u)인 줄이 사이트의 버튼 앞에서 끝나는 폭. left와 bottom은 기기의 픽셀이다.
  private clear(left: number, bottom: number, w: number) {
    const corner = siteCorner(devicePixelRatio);
    return bottom > this.height - corner ? Math.min(w, Math.floor((this.width - corner - left) / this.u)) : w;
  }

  // 코드 칸과 "들어가기". (x, y)는 기기의 픽셀, w는 u다.
  private drawCode(x: number, y: number, w: number) {
    const { code, go, u } = this;
    const side = Math.ceil(line([["들어가기", INK]], u).width / u) + 2 * START.go;
    const wide = w - side - GAP;
    const face = canvasOf("code-face");
    this.put(code, x, y, wide * u, CONTROL * u);
    this.size(face, x, y, wide * u, CONTROL * u);
    const g = face.getContext("2d")!;
    this.frame(g, code.disabled ? "button-disabled" : "field", wide, CONTROL);
    // placeholder는 글이 칸보다 작으면 브라우저마다 높이가 달라 직접 그린다.
    if (code.value === "") line([["코드 6글자", code.disabled ? ON_SPENT : MUTED]], u).write(g, START.go * u, (CONTROL / 2) * u);
    this.drawButton(go, x + (wide + GAP) * u, y, side, CONTROL, (color) => line([["들어가기", color]], u));
  }

  // 대기하는 비밀방. withAi는 AI를 넣기로 했는가, copied는 링크를 방금 복사했는가다.
  drawLobby({ host, accompanied, people, capacity, code, link }: Lobby, withAi: boolean, copied: boolean, now: number) {
    const { copy, ai, begin, u, opening: { tight, top: y, lobby: { x, w, h, side, start, head, code: codeAt, link: linkAt, foot } } } = this;
    const card = canvasOf("room");
    ai.hidden = !host;
    begin.hidden = !host || !(withAi || accompanied);
    const dots = begin.hidden ? this.dotsAt(now) : 0;
    if (this.same(card, `${host} ${people} ${code} ${copied} ${withAi} ${begin.hidden} ${dots} ${[copy, ai, begin].map((each) => this.pressing(each))}`)) return;
    const g = this.panel(card, "panel", x, y, w, h);
    const inner = w - 2 * side;
    line([["비밀방 코드", INK]], u).write(g, side * u, head * u);
    const count = joined([this.icon("icon-alive"), line([[`${people}`, VALUE], [`/${capacity}명`, INK]], u)], GAP * u);
    count.write(g, (w - side) * u - count.width, head * u);
    const letters = joined([...code].map((letter) => line([[letter, INK]], u, BIG)), SHOWN.letters * u);
    const codeWide = tight ? Math.ceil(letters.width / u) + 2 * SHOWN.code : inner;
    this.shownBox(g, side, codeAt.y, codeWide, codeAt.h);
    letters.write(g, (side + codeWide / 2) * u - letters.width / 2, (codeAt.y + codeAt.h / 2) * u);
    const from = side + (tight ? codeWide + SHOWN.apart : 0);
    const linkWide = w - side - SHOWN.copy - GAP - from;
    this.shownBox(g, from, linkAt, linkWide, CONTROL);
    shortened(link.replace(/^https?:\/\//, ""), INK, (linkWide - 2 * SHOWN.link) * u, u)?.write(g, (from + SHOWN.link) * u, (linkAt + CONTROL / 2) * u);
    copy.setAttribute("aria-label", copied ? "복사됨" : "링크 복사");
    this.drawButton(copy, x + (w - side - SHOWN.copy) * u, y + linkAt * u, SHOWN.copy, CONTROL, () =>
      joined([line([copied ? ["복사됨", GOOD] : ["링크 복사", INK]], u), this.icon(copied ? "icon-check" : "icon-copy")], GAP * u));
    const last = this.clear(x + side * u, y + (foot + start) * u, inner);
    const choice = joined([this.checkBox(withAi), line([["AI 넣기", INK]], u)], GAP * u);
    const choiceWide = Math.ceil(choice.width / u) + 2 * START.go;
    if (host) {
      ai.setAttribute("aria-pressed", `${withAi}`);
      this.drawButton(ai, x + side * u, y + foot * u, choiceWide, start, () => choice);
    }
    const left = side + (host ? choiceWide + GAP : 0);
    const wide = side + last - left;
    if (!begin.hidden) return this.drawPrimary(begin, x + left * u, y + foot * u, wide, start, wide, (color) => line([["시작", color]], u, BIG));
    g.fillStyle = PAPER_SHADE;
    g.fillRect(left * u, foot * u, wide * u, start * u);
    const waiting = this.dotted(host ? "친구를 기다리고 있어요" : "방장이 시작하기를 기다리고 있어요", INK, dots, TEXT);
    waiting.write(g, (left + wide / 2) * u - waiting.width / 2, (foot + start / 2) * u);
  }

  // 켜고 끄는 네모. 켜면 안에 체크가 있다.
  private checkBox(on: boolean): Row {
    const { u } = this;
    const check = this.icon("icon-check");
    const write = (g: Pen, left: number, middle: number) => {
      const [x, y] = [Math.round(left), Math.round(middle - (ICON / 2) * u)];
      g.fillStyle = INK;
      g.fillRect(x, y, ICON * u, ICON * u);
      g.fillStyle = FIELD;
      g.fillRect(x + u, y + u, (ICON - 2) * u, (ICON - 2) * u);
      if (on) check.write(g, left, middle);
    };
    return { width: ICON * u, height: ROW, write };
  }

  // 보이기만 하는 코드와 링크의 바탕. 길이는 u다.
  private shownBox(g: Pen, x: number, y: number, w: number, h: number) {
    const { u } = this;
    g.fillStyle = PAPER_SHADE;
    g.fillRect(x * u, y * u, w * u, h * u);
    g.fillStyle = FIELD;
    g.fillRect((x + 1) * u, (y + 1) * u, (w - 2) * u, (h - 2) * u);
  }

  // 주요 버튼. (x, y)는 기기의 픽셀, w와 h는 u고, green(u)까지만 누를 수 있는 그림이다.
  private drawPrimary(button: HTMLButtonElement, x: number, y: number, w: number, h: number, green: number, content: (color: string) => Row) {
    const { u } = this;
    const pressed = this.pressing(button) && !button.disabled;
    const g = this.faceOf(button, x, y, w, h);
    const paint = (name: FrameName, color: string, drop: number, from: number, to: number) => {
      const { width, write } = content(color);
      g.save();
      g.beginPath();
      g.rect(from * u, 0, (to - from) * u, h * u);
      g.clip();
      this.frame(g, name, w, h);
      write(g, (w * u - width) / 2, ((h - START.shade) / 2 + drop) * u);
      g.restore();
    };
    paint("button-disabled", ON_SPENT, SPENT_DROP, green, w);
    paint(pressed ? "button-primary-pressed" : "button-primary", ON_ACTION, pressed ? PRESS_DROP : 0, 0, green);
  }

  // 보통의 버튼. (x, y)는 기기의 픽셀, w와 h는 u다.
  private drawButton(button: HTMLButtonElement, x: number, y: number, w: number, h: number, content: (color: string) => Row) {
    const { u } = this;
    const [name, color, drop] = button.disabled ? ["button-disabled", ON_SPENT, SPENT_DROP] as const
      : this.pressing(button) ? ["button-pressed", INK, PRESS_DROP] as const : ["button", INK, 0] as const;
    const g = this.faceOf(button, x, y, w, h);
    const { width, write } = content(color);
    this.frame(g, name, w, h);
    write(g, (w * u - width) / 2, ((h - START.shade) / 2 + drop) * u);
  }

  private faceOf(button: HTMLButtonElement, x: number, y: number, w: number, h: number) {
    const { u } = this;
    const face = button.firstElementChild as HTMLCanvasElement;
    this.put(button, x, y, w * u, h * u);
    this.size(face, 0, 0, w * u, h * u);
    return face.getContext("2d")!;
  }

  // 판이 없을 때 가운데에 놓는 판. 첫 줄이 큰 글이다. null이면 감춘다.
  drawCard(lines: string[] | null) {
    const card = canvasOf("card");
    card.hidden = lines === null;
    if (!lines || this.same(card, lines.join("\n"))) return;
    this.centerPanel(card, lines.map((text, i) => line([[text, INK]], this.u, i === 0 ? BIG : TEXT)));
  }

  // 결과의 판. ran은 내가 그 판을 뛰었는가고, 아니면 내 결과의 줄이 없다. best는 내 최고 점수, left는 결과가 끝날 때까지 남은 박자(실수)다.
  // toLobby면 그 뒤에 다음 판이 아니라 대기로 간다.
  drawResult(result: Result | null, ran: boolean, best: number, left: number, toLobby: boolean) {
    const card = canvasOf("result");
    const time = canvasOf("time");
    card.hidden = time.hidden = result === null;
    if (!result) return;
    if (result !== this.resultDrawn) this.drawn.delete(card);
    this.resultDrawn = result;
    const { u } = this;
    const { kind, x, y, w, h, row, first, second, rows, mine, last } = this.placeOf(ran, result.lines.length);
    const inLine = kind === "line";
    const carries = !toLobby && result.lines.some((each) => each.mine && each.rank === 1);
    const record = line([["내 최고 ", INK], [`${best}`, VALUE], ["점", INK]], u);
    // 가장 낮은 배치에서는 내 결과가 남은 시간의 앞에 선다.
    const before = !ran || !inLine ? null : carries ? joined([line([["안고 가요", INK]], u), record], APART.part * u) : record;
    const middle = (top: number, height: number) => (top + height / 2) * u;
    if (!this.same(card, `${ran} ${best} ${carries}`)) {
      const g = this.panel(card, "panel", x, y, w, h);
      this.writeWinner(g, result, w, inLine, middle(first, inLine ? ICON : BIG_ROW), middle(second, ICON));
      result.lines.forEach((each, i) => this.writeLine(g, each, w, rows + i * row, row));
      if (ran && !inLine) {
        if (carries) line([["점수를 안고 가요", INK]], u).write(g, PAD_SIDE * u, middle(mine, ICON));
        record.write(g, (w - PAD_SIDE) * u - record.width, middle(mine, ICON));
      }
      before?.write(g, PAD_SIDE * u, middle(last, TIME_HEIGHT));
    }
    const until = line([[toLobby ? "대기실까지 " : "다음 판까지 ", INK], [`${Math.ceil(left / TICKS_PER_SECOND)}`, VALUE]], u);
    const from = PAD_SIDE + (before ? Math.ceil(before.width / u) + APART.part : 0);
    const wide = w - PAD_SIDE - from;
    const bar = wide - Math.ceil(until.width / u) - APART.bar;
    const filled = Math.ceil(bar * Math.min(left / (RESULT_SECONDS * TICKS_PER_SECOND), 1));
    if (this.same(time, `${ran} ${toLobby} ${from} ${Math.ceil(left / TICKS_PER_SECOND)} ${filled}`)) return;
    this.size(time, x + from * u, y + last * u, wide * u, TIME_HEIGHT * u);
    const g = time.getContext("2d")!;
    until.write(g, 0, (TIME_HEIGHT / 2) * u);
    if (bar < BAR.least) return;
    const top = ((TIME_HEIGHT - BAR.height) / 2) * u;
    g.fillStyle = BAR_TRACK;
    g.fillRect((wide - bar) * u, top, bar * u, BAR.height * u);
    g.fillStyle = ACTION;
    g.fillRect((wide - bar) * u, top, filled * u, BAR.height * u);
  }

  // 1등의 자리. at과 below는 첫 줄과 둘째 줄의 가운데다(기기의 픽셀).
  private writeWinner(g: Pen, { lines }: Result, w: number, inLine: boolean, at: number, below: number) {
    const { u } = this;
    const left = PAD_SIDE * u;
    const { rank, look, name, streak, score } = lines[0]!;
    const size = inLine ? TEXT : BIG;
    if (rank !== 1) {
      const none = line([["1등이 없어요", INK]], u, size);
      const why = line([["마지막에 함께 탈락했어요", INK]], u);
      none.write(g, left, at);
      return why.write(g, inLine ? left + none.width + APART.part * u : left, inLine ? at : below);
    }
    const points = line([[`${score}`, VALUE], ["점", INK]], u);
    const won = streak === null ? [] : [this.streakRow([[`${streak}`, VALUE], ["연승", INK]])];
    const who = joined([joined([this.icon("icon-crown"), line([["1등", INK]], u, size)], APART.icon * u), this.icon(`face-${look}`)], APART.face * u);
    who.write(g, left, at);
    const rest = joined(inLine ? [...won, points] : [points, ...won], APART.part * u);
    const right = (w - PAD_SIDE) * u - (inLine ? rest.width + APART.face * u : 0);
    const from = left + who.width + APART.icon * u;
    shortened(name, INK, right - from, u)?.write(g, from, at);
    rest.write(g, inLine ? (w - PAD_SIDE) * u - rest.width : left, inLine ? at : below);
  }

  // 열의 등수 한 줄. top과 high는 u다.
  private writeLine(g: Pen, { rank, look, name, streak, score, mine }: Result["lines"][number], w: number, top: number, high: number) {
    const { u } = this;
    if (mine) {
      g.fillStyle = MINE;
      g.fillRect(LIST.mine * u, top * u, (w - 2 * LIST.mine) * u, high * u);
      g.fillStyle = ACTION;
      g.fillRect(LIST.mine * u, top * u, LIST.mine * u, high * u);
    }
    const middle = (top + high / 2) * u;
    // 그림은 u에 맞춰 놓는다.
    const iconMiddle = (top + Math.floor((high - ICON) / 2) + ICON / 2) * u;
    const place = line([[`${rank}`, VALUE]], u);
    const points = line([[`${score}`, VALUE]], u);
    const right = (w - PAD_SIDE) * u;
    place.write(g, LIST.rank * u - place.width, middle);
    this.icon(`face-${look}`).write(g, LIST.face * u, iconMiddle);
    points.write(g, right - points.width, middle);
    let end = right - points.width;
    if (streak !== null) {
      const count = line([[`${streak}`, VALUE]], u);
      const flame = this.icon("icon-streak");
      const from = right - LIST.score * u - count.width;
      count.write(g, from, middle);
      end = from - APART.streak * u - flame.width;
      flame.write(g, end, iconMiddle);
    }
    shortened(name, INK, end - (LIST.name + APART.icon) * u, u)?.write(g, LIST.name * u, middle);
  }

  private streakRow(words: Words) {
    return joined([this.icon("icon-streak"), line(words, this.u)], APART.streak * this.u);
  }

  private icon(name: string): Row {
    const { image } = this.art.named(name);
    return { width: image.width, height: ROW, write: (g, left, middle) => g.drawImage(image, Math.round(left), Math.round(middle - image.height / 2)) };
  }

  drawSound(on: boolean, shown: boolean) {
    this.sound.hidden = !shown;
    const pressed = this.pressing(this.sound);
    if (this.same(this.sound, `${on} ${pressed}`)) return;
    this.sound.setAttribute("aria-pressed", `${on}`);
    const { u } = this;
    const g = (this.sound.firstElementChild as HTMLCanvasElement).getContext("2d")!;
    g.clearRect(0, 0, TOOL.side * u, TOOL.side * u);
    this.frame(g, pressed ? "button-pressed" : "button", TOOL.side, TOOL.side);
    const { image } = this.art.named(on ? "icon-sound" : "icon-sound-off");
    g.drawImage(image, ((TOOL.side - ICON) / 2) * u, (TOOL.icon + (pressed ? PRESS_DROP : 0)) * u);
  }

  // 혼자 하는 판의 도구. usable이 거짓이면 누를 수 없는 틀이고, armed는 한 번 누른 동안이다. ran은 결과가 보일 때 내가 그 판을 뛰었는가고, 결과가 없으면 null이다.
  // 소리 버튼을 감춰야 하면 참을 돌려준다.
  drawSolo(usable: boolean, armed: boolean, ran: boolean | null) {
    const { solo, inset, u } = this;
    const { below, alone, label } = placeSolo(this.width, this.height, devicePixelRatio, armed, ran === null ? null : this.placeOf(ran).y);
    const pressed = usable && this.pressing(solo);
    solo.hidden = false;
    if (this.same(solo, `${usable} ${below} ${alone} ${label} ${pressed}`)) return alone;
    solo.setAttribute("aria-label", armed ? label : "혼자 하는 중");
    solo.setAttribute("aria-disabled", `${!usable}`);
    solo.tabIndex = usable ? 0 : -1;
    const words = label && line([[label, usable ? (armed ? WARN : INK) : ON_SPENT]], u);
    const { width, write } = joined([...(words ? [words] : []), ...(armed ? [] : [this.icon("icon-solo")])], GAP * u);
    const wide = Math.ceil(width / u) + 2 * TOOL.pad;
    const around = (TOOL.target - TOOL.side) / 2;
    const right = this.width - inset.right - (below || alone ? 0 : TOOL.target * u);
    const left = right - (wide + 2 * around) * u;
    // 좁아지거나 모퉁이로 옮겨도 처음 누른 자리를 또 누르면 먹게 한다.
    const from = armed ? Math.min(left, this.soloLeft) : left;
    this.soloLeft = from;
    this.put(solo, from, inset.top + (below ? TOOL.target * u : 0), right - from, TOOL.target * u);
    const face = solo.firstElementChild as HTMLCanvasElement;
    this.size(face, left - from + around * u, around * u, wide * u, TOOL.side * u);
    const g = face.getContext("2d")!;
    const name = usable ? (pressed ? "button-pressed" : "button") : "button-disabled";
    this.frame(g, name, wide, TOOL.side);
    if (armed) this.warnEdge(g, name, wide, TOOL.side);
    write(g, (wide * u - width) / 2, (TOOL.icon + ICON / 2 + (usable ? (pressed ? PRESS_DROP : 0) : SPENT_DROP)) * u);
    return alone;
  }

  // 버튼의 틀에서 바깥 줄만 WARN으로 칠한다.
  private warnEdge(g: Pen, name: "button" | "button-pressed" | "button-disabled", w: number, h: number) {
    const { u } = this;
    const edge = layer(w * u, h * u);
    this.frame(edge, name, w, h);
    edge.globalCompositeOperation = "source-in";
    edge.fillStyle = WARN;
    edge.fillRect(0, 0, w * u, h * u);
    edge.globalCompositeOperation = "destination-out";
    edge.translate(u, u);
    this.frame(edge, name, w - 2, h - 2);
    g.drawImage(edge.canvas, 0, 0);
  }

  // 연결이 끊긴 동안의 안내. now는 밀리초, next는 연결되면 어떻게 되는가다.
  drawAway(away: boolean, now: number, next = "") {
    byId("veil").hidden = !away;
    const card = canvasOf("away");
    const dots = this.dotsAt(now);
    if (!away || this.same(card, `${dots} ${next}`)) return;
    this.centerPanel(card, [this.dotted("다시 연결하고 있어요", INK, dots), line([[next, INK]], this.u)]);
  }

  // "…"은 STEP_MS의 여섯 단마다 점 하나씩 는다.
  private dotsAt(now: number) {
    return calm.matches ? 3 : (Math.floor(now / (DOT_STEPS * STEP_MS)) % 3) + 1;
  }

  // 글 뒤에 "…"의 점을 dots개까지만 보인다. 폭은 셋일 때와 같다.
  private dotted(text: string, color: string, dots: number, size = BIG): Row {
    const { u } = this;
    const all = line([["…", color]], u, size);
    const shown: Row = {
      ...all,
      write: (g, left, middle) => {
        g.save();
        g.beginPath();
        g.rect(left, middle - (BIG_ROW / 2) * u, (all.width * dots) / 3, BIG_ROW * u);
        g.clip();
        all.write(g, left, middle);
        g.restore();
      },
    };
    return { ...joined([line([[text, color]], u, size), shown], 0), height: all.height };
  }

  // 머리 위의 연승. 판의 캔버스에 1:1로 놓는다.
  mark(streak: number) {
    const made = this.marks.get(streak);
    if (made) return made;
    const { u } = this;
    const digits = [...String(streak)];
    const width = MARK.base + MARK.digit * digits.length;
    const g = layer(width * u, MARK.height * u);
    g.drawImage(this.art.named("icon-streak-small").image, 3 * u, 3 * u);
    const left = (MARK.flame + width - MARK.digit * digits.length) / 2;
    digits.forEach((digit, i) => {
      const { width: room, write } = line([[digit, ON_ACTION]], u, TEXT, NIGHT);
      write(g, (left + MARK.digit * (i + 0.5)) * u - room / 2, (MARK.height / 2) * u);
    });
    this.marks.set(streak, g.canvas);
    return g.canvas;
  }

  // 결과의 판이 왼쪽 열에서 위로부터 high(u)까지 놓인 것에 GAP보다 가까이 온다.
  private crowded(high: number, ran: boolean, lines: number) {
    const { inset, tier: { EDGE, MAP }, u } = this;
    const { x, y } = this.placeOf(ran, lines);
    return x < inset.left + (EDGE + MAP + GAP) * u && y < inset.top + (EDGE + high + GAP) * u;
  }

  // 결과에서는 남은 수가 없고, 결과의 판이 가까이 오면 지도도 없다.
  private drawPanel(alive: number, all: number, phase: Phase, ran: boolean) {
    const { inset, tier: { EDGE, MAP }, u } = this;
    const canvas = canvasOf("panel");
    const over = phase === "over";
    canvas.hidden = this.map.canvas.hidden = over && this.crowded(MAP, ran, all);
    if (canvas.hidden || this.same(canvas, over ? "" : `${alive}/${all}`)) return;
    const g = this.panel(canvas, "panel", inset.left + EDGE * u, inset.top + EDGE * u, MAP, MAP + (over ? 0 : ALIVE_HEIGHT));
    // 지도의 바탕으로 골목이 비치게 비운다.
    const map = (MAP - 2 * MAP_PAD) * u;
    g.clearRect(MAP_PAD * u, MAP_PAD * u, map, map);
    if (over) return;
    const { width, write } = line([[`${alive}`, VALUE], [`/${all}`, INK]], u);
    const left = Math.round((MAP * u - (ICON + COUNT_GAP) * u - width) / 2);
    const middle = MAP + ALIVE_HEIGHT - ALIVE_BELOW;
    g.drawImage(this.art.named("icon-alive").image, left, (middle - ICON / 2) * u);
    write(g, left + (ICON + COUNT_GAP) * u, middle * u);
  }

  // 점수 띠와 그 옆의 자리. 구경하는 동안에는 점수의 앞에 내 등수가 선다. 내 점수가 없으면 띠도 없다.
  private drawStrip(phase: Phase, rank: number | null, score: number | null, chip: string) {
    const strip = canvasOf("strip");
    const slot = canvasOf("chip");
    strip.hidden = phase === "over" || score === null;
    slot.hidden = phase !== "run" || chip === "";
    const ranked = spectating(phase);
    const { inset, tier: { EDGE, MAP }, u } = this;
    const x = inset.left + (EDGE + MAP + GAP) * u;
    const y = inset.top + EDGE * u;
    if (!strip.hidden && !this.same(strip, `${ranked ? rank : ""} ${score}`)) {
      const { width, write } = ranked
        ? joined([line([[`${rank}`, VALUE], ["등", INK]], u), line([[`${score}점`, INK]], u)], RANK_GAP * u)
        : line([[`${score}`, VALUE], ["점", INK]], u);
      this.stripWidth = lowPanelWidth(width / u);
      write(this.panel(strip, "panel-low", x, y, this.stripWidth, LOW_HEIGHT), (this.stripWidth * u - width) / 2, (LOW_HEIGHT / 2) * u);
    }
    if (!slot.hidden && !this.same(slot, `${this.stripWidth} ${chip}`)) {
      const { width, write } = line([[chip, ON_ACTION]], u);
      const wide = Math.ceil(width / u) + 2 * CHIP.pad;
      const g = this.box(slot, x + (this.stripWidth + CHIP.gap) * u, y + CHIP.below * u, wide, CHIP.height, ACTION_DARK);
      g.fillStyle = ACTION;
      g.fillRect(0, 0, wide * u, CHIP.height * u);
      write(g, (wide * u - width) / 2, (CHIP.height / 2) * u);
    }
    if (chip !== this.chip && !slot.hidden) this.move(slot, [`translateY(${this.css(-CHIP.bounce * u)})`, "none"], 2);
    this.chip = chip;
  }

  // 결과에서는 남은 수가 비운 만큼 올라간다. 결과의 판이 가까이 오면 없다.
  private drawNotices(notices: Notice[], all: number, phase: Phase, ran: boolean) {
    const { inset, tier: { EDGE, MAP, notices: most }, u } = this;
    const above = MAP + (phase === "over" ? 0 : ALIVE_HEIGHT) + GAP;
    byId("notices").hidden = phase === "over" && this.crowded(above + most * (NOTICE.height + NOTICE.gap) - NOTICE.gap, ran, all);
    const shown = notices.slice(-most);
    for (const [notice, slip] of this.slips) {
      if (shown.includes(notice)) continue;
      slip.remove();
      this.slips.delete(notice);
      this.drawn.delete(slip);
    }
    shown.forEach((notice, i) => {
      const slip = this.slips.get(notice) ?? document.createElement("canvas");
      if (this.same(slip, `${above} ${i}`)) return;
      const y = EDGE + above + i * (NOTICE.height + NOTICE.gap);
      const g = this.panel(slip, "panel-low", inset.left + EDGE * u, inset.top + y * u, MAP, NOTICE.height);
      const { look, cause } = notice;
      const icon = (name: string) => this.art.named(name);
      const why = icon(typeof cause === "object" ? `face-${cause.look}` : cause === "exit" ? "icon-exit" : `icon-cause-${cause}`);
      const left = (MAP - 2 * NOTICE.every - ICON) / 2;
      [icon(`face-${look}`), icon("icon-crash"), why].forEach(({ image }, k) => g.drawImage(image, (left + k * NOTICE.every) * u, NOTICE.top * u));
      if (this.slips.has(notice)) return;
      this.slips.set(notice, slip);
      byId("notices").append(slip);
      this.move(slip, [`translateX(${this.css(-NOTICE.steps * NOTICE.slide * u)})`, "none"], NOTICE.steps);
    });
  }

  // 구경의 안내. 앞과 다음 상대로 바꾸는 버튼 사이에 따라가는 상대의 얼굴이 있다.
  private drawFollow(followed: number, phase: Phase) {
    const { u } = this;
    const follow = canvasOf("follow");
    const appears = phase === "watch" && follow.hidden;
    follow.hidden = phase !== "watch";
    for (const { button } of this.switches) button.hidden = follow.hidden;
    if (follow.hidden) return;
    if (!this.same(follow, `${followed}`)) {
      const x = Math.round(this.width / 2) - (SWITCH.face / 2) * u;
      const g = this.panel(follow, "panel-low", x, this.height - this.bandBelow(phase, false), SWITCH.face, SWITCH.side);
      const { art, x: from, y: top, w, h } = this.art.named(`face-${followed}`);
      const { dots } = this.art;
      const size = SWITCH.portrait * u;
      g.imageSmoothingEnabled = false;
      g.drawImage(art, from, top, w * dots, h * dots, ((SWITCH.face - SWITCH.portrait) / 2) * u, ((SWITCH.side - SWITCH.portrait) / 2) * u, size, size);
    }
    for (const { button, toward, icon, key } of this.switches) {
      const picture = button.firstElementChild as HTMLCanvasElement;
      const pressed = this.pressing(button);
      if (!this.same(button, `${pressed} ${keys.matches}`)) this.drawSwitch(picture.getContext("2d")!, pressed, keys.matches ? key : this.art.named(icon));
      if (appears) this.sway(picture, toward);
    }
  }

  // 구경의 안내 위의 한 줄. null이면 감춘다.
  private drawWhy(text: string | null) {
    const why = canvasOf("why");
    why.hidden = text === null;
    if (text === null || this.same(why, text)) return;
    const { u } = this;
    const { width, write } = line([[text, INK]], u);
    const wide = lowPanelWidth(width / u);
    const x = Math.round(this.width / 2) - (wide / 2) * u;
    write(this.panel(why, "panel-low", x, this.height - this.bandBelow("watch", true), wide, LOW_HEIGHT), (wide * u - width) / 2, (LOW_HEIGHT / 2) * u);
  }

  private drawSwitch(g: Pen, pressed: boolean, sign: string | Sprite) {
    const { u } = this;
    const side = SWITCH.side * u;
    const middle = (SWITCH.middle + (pressed ? PRESS_DROP : 0)) * u;
    g.clearRect(0, 0, side, side);
    this.frame(g, pressed ? "button-pressed" : "button", SWITCH.side, SWITCH.side);
    if (typeof sign === "string") {
      const { width, write } = line([[sign, INK]], u, BIG);
      return write(g, (side - width) / 2, middle);
    }
    // 점을 고르게 세 배로 키운 뒤 줄여야 점마다의 크기가 같다.
    const { art, x, y, w, h } = sign;
    const { dots } = this.art;
    const big = layer(w * dots * 3, h * dots * 3);
    big.imageSmoothingEnabled = false;
    big.drawImage(art, x, y, w * dots, h * dots, 0, 0, big.canvas.width, big.canvas.height);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    const size = SWITCH.icon * u;
    g.drawImage(big.canvas, (side - size) / 2, middle - size / 2, size, size);
  }

  // 처음 나타날 때 바깥쪽으로 갔다 온다. 한 번에 네 단이다.
  private sway(picture: HTMLElement, toward: number) {
    if (calm.matches) return;
    const steps = [0, SWITCH.sway / 2, SWITCH.sway, SWITCH.sway / 2, 0];
    const transform = steps.map((far) => `translateX(${this.css(toward * Math.round(far * this.u))})`);
    picture.animate({ transform, easing: "step-end" }, { duration: SWITCH.swayMs, iterations: SWITCH.sways });
  }

  // 자리는 셈이 시작될 때 한 번 고른다.
  private drawGuide(play: Play, shown: boolean, myHeight: number) {
    const { height, inset, tier: { EDGE, MAP, JUMP_PAD }, u } = this;
    if (play !== this.guided) {
      this.guided = play;
      this.guideOnTop = myHeight > height / 2 + GUIDE.lower * u;
    }
    const guide = canvasOf("guide");
    guide.hidden = !shown;
    const text = controlsText();
    if (!shown || this.same(guide, `${this.guideOnTop} ${text}`)) return;
    const { width, write } = line([[text, INK]], u);
    const wide = lowPanelWidth(width / u);
    const from = inset.left + (EDGE + (this.guideOnTop ? MAP : 0)) * u;
    const to = this.width - inset.right - (EDGE + (this.guideOnTop ? 0 : JUMP_SIZE + 2 * JUMP_PAD)) * u;
    const y = this.guideOnTop ? inset.top + GUIDE.top * u : height - inset.bottom - (EDGE + LOW_HEIGHT) * u;
    write(this.panel(guide, "panel-low", Math.round((from + to - wide * u) / 2), y, wide, LOW_HEIGHT), (wide * u - width) / 2, (LOW_HEIGHT / 2) * u);
  }

  // filled는 아래에서 차오른 높이(u)다.
  private drawJump(filled: number) {
    const face = canvasOf("jump-face");
    const pressed = this.pressing(this.jump) && filled === JUMP_SIZE;
    if (this.same(face, `${filled} ${pressed}`)) return;
    const { u } = this;
    const g = face.getContext("2d")!;
    const { width, write } = line([["담 넘기", ON_ACTION]], u);
    const spent = line([["담 넘기", ON_SPENT]], u);
    const middle = LABEL.middle + (pressed ? PRESS_DROP : 0);
    const paint = (name: string, label: typeof write, top: number, height: number) => {
      g.save();
      g.beginPath();
      g.rect(0, top * u, JUMP_SIZE * u, height * u);
      g.clip();
      g.drawImage(this.art.named(name).image, 0, 0);
      label(g, (JUMP_SIZE * u - width) / 2, middle * u);
      g.restore();
    };
    g.clearRect(0, 0, face.width, face.height);
    paint("jump-spent", spent.write, 0, JUMP_SIZE - filled);
    paint(pressed ? "jump-pressed" : "jump", write, JUMP_SIZE - filled, filled);
  }

  // 줄을 위에서부터 놓아 창의 가운데에 두는 판
  private centerPanel(canvas: HTMLCanvasElement, rows: Row[]) {
    const { tier: { short }, u } = this;
    const pad = short ? { top: 7, bottom: 7 } : { top: 9, bottom: 8 };
    const wide = Math.ceil(Math.max(...rows.map((row) => row.width)) / u) + 2 * PAD_SIDE;
    const high = rows.reduce((sum, row) => sum + row.height, pad.top + pad.bottom);
    const x = Math.round((this.width - wide * u) / 2);
    const y = Math.round((this.height - high * u) / 2);
    const g = this.panel(canvas, "panel", x, y, wide, high);
    let top = pad.top;
    for (const { width, height, write } of rows) {
      write(g, (wide * u - width) / 2, (top + height / 2) * u);
      top += height;
    }
  }

  private pressing(button: HTMLElement) {
    return [...this.presses.values()].includes(button);
  }

  // 마지막으로 그린 것과 같으면 참이다.
  private same(part: HTMLElement, value: string) {
    if (this.drawn.get(part) === value) return true;
    this.drawn.set(part, value);
    return false;
  }

  // 움직임은 STEP_MS마다 한 단이다(DESIGN.md의 "Motion").
  private move(part: HTMLElement, transform: string[], steps: number) {
    if (!calm.matches) part.animate({ transform }, { duration: steps * STEP_MS, easing: `steps(${steps})` });
  }

  // 판의 틀을 그리고, 왼쪽 위 귀퉁이가 (0, 0)인 펜을 돌려준다. (x, y)는 기기의 픽셀, w와 h는 u다.
  private panel(canvas: HTMLCanvasElement, name: "panel" | "panel-low", x: number, y: number, w: number, h: number) {
    const g = this.box(canvas, x, y, w, h, LINE);
    this.frame(g, name, w, h);
    return g;
  }

  private frame(g: Pen, name: FrameName, w: number, h: number) {
    if (!this.art.has(name)) return plate(g, w, h, this.u, FLAT[name]!);
    const { image } = this.art.named(name);
    const tiled = name.startsWith("panel");
    const c = CORNER * this.u;
    const right = w * this.u - c;
    const bottom = h * this.u - c;
    g.imageSmoothingEnabled = false;
    for (const [from, to, height] of [[0, 0, c], [c, c, bottom - c], [2 * c, bottom, c]] as const) {
      g.drawImage(image, 0, from, c, c, 0, to, c, height);
      g.drawImage(image, 2 * c, from, c, c, right, to, c, height);
      if (to > 0 || !tiled) g.drawImage(image, c, from, c, c, c, to, right - c, height);
    }
    if (!tiled) return;
    // 위쪽의 기와는 늘리지 않고 되풀이한다.
    for (let to = c; to < right; to += c) {
      const width = Math.min(c, right - to);
      g.drawImage(image, c, 0, width, c, to, 0, width, c);
    }
  }

  // 크기가 w×h이고 그 바깥에 1u의 줄을 두른 네모
  private box(canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number, color: string) {
    const { u } = this;
    this.size(canvas, x - u, y - u, (w + 2) * u, (h + 2) * u);
    const g = canvas.getContext("2d")!;
    plate(g, w + 2, h + 2, u, color);
    g.translate(u, u);
    return g;
  }

  // 캔버스의 점 하나가 기기의 픽셀 하나가 되게 놓는다. 그려 둔 것은 지워진다.
  private size(canvas: HTMLCanvasElement, x: number, y: number, width: number, height: number) {
    canvas.width = width;
    canvas.height = height;
    this.put(canvas, x, y, width, height);
  }

  private put(part: HTMLElement, x: number, y: number, width: number, height: number) {
    Object.assign(part.style, { left: this.css(x), top: this.css(y), width: this.css(width), height: this.css(height) });
  }

  private css(pixels: number) {
    return `${pixels / devicePixelRatio}px`;
  }
}
