// 판 위에 겹치는 화면(DESIGN.md의 "Play", "Spectate", "Components"). 요소마다 캔버스를 하나씩 두고, 값이 바뀐 것만 다시 그린다.
import { jumpFilled, measure } from "./layout.ts";
import type { News, Notice } from "./news.ts";
import type { Play } from "./path.ts";
import { layer, lookOf, type Sprite, type Sprites } from "./sprites.ts";
import { ACTION, ACTION_DARK, INK, LINE, NIGHT, ON_ACTION, ON_SPENT, RUNNERS, STEP_MS, VALUE } from "./tuning.ts";

// 아래의 길이는 모두 u다.
const TEXT = 12;
const BIG = 24;
const BIG_ROW = 24;
// 글의 크기에 대한 비율
const BASELINE = 0.36;
const DIGIT = 0.6416;
const CORNER = 8;
const ICON = 16;
// 달리는 그림에서 모자와 얼굴만 드는 네모(배치하는 단위). 맨 윗줄은 그림 사이의 빈 줄이다.
const HEAD = { x: 2, y: -1, size: 32 };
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
// 구경의 안내. 버튼은 side×side, 얼굴 판은 face×side이고, 그림의 가운데는 버튼의 위 끝에서 middle만큼 아래다.
const SWITCH = { side: 44, face: 52, icon: 24, middle: 21, sway: 5, swayMs: 500, sways: 3 };
// flame은 불꽃의 오른쪽 끝이다.
const MARK = { height: 16, base: 14, digit: 10, flame: 11 };

const FONT_SECONDS = 8;

type Words = [text: string, color: string][];
type Pen = CanvasRenderingContext2D;
// 한 줄에 놓는 것. 폭은 기기의 픽셀이고 높이는 u다. middle은 줄의 가운데다.
interface Row { width: number; height: number; write: (g: Pen, left: number, middle: number) => void }
// out은 방금 탈락해 안내가 아직 없는 구경, watch는 그 뒤의 구경, over는 결과가 보이는 동안이다.
export type Phase = "run" | "out" | "watch" | "over";
const spectating = (phase: Phase) => phase === "out" || phase === "watch";

const byId = (id: string) => document.getElementById(id)!;
const canvasOf = (id: string) => byId(id) as HTMLCanvasElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const keys = matchMedia("(hover: hover) and (pointer: fine)");
const ruler = layer();
export const controlsText = () => (keys.matches ? "방향키로 꺾고, 스페이스로 담을 넘는다" : "밀어서 꺾고, 버튼으로 담을 넘는다");

// 받지 못하면 기기의 글꼴로 간다. 늦게 와서 두 글꼴이 섞이지 않게, 다 받은 뒤에만 쓴다.
export async function loadFont() {
  try {
    const answer = await fetch("fonts/Pretendard-SemiBold.woff2", { signal: AbortSignal.timeout(FONT_SECONDS * 1000) });
    document.fonts.add(await new FontFace("Pretendard", await answer.arrayBuffer(), { weight: "600" }).load());
  } catch (error) {
    console.warn(`글꼴을 받지 못했다: ${error}`);
  }
}

// 글 한 줄. 캔버스에는 숫자의 폭을 같게 하는 설정이 없어 숫자는 한 자씩 놓는다.
function line(words: Words, u: number, size = TEXT): Row {
  const font = `600 ${size * u}px Pretendard, system-ui, sans-serif`;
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
    for (const { piece, color, x } of pieces) {
      g.fillStyle = color;
      g.fillText(piece, Math.round(left) + x, Math.round(middle + BASELINE * size * u));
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
  // 생김새 번호마다의 얼굴. 얼굴 그림이 오기 전까지 달리는 그림에서 자른다.
  private readonly heads;
  // 안내에 크게 놓는 얼굴. 그림의 크기 그대로다.
  private readonly faces;
  private readonly slips = new Map<Notice, HTMLCanvasElement>();
  private readonly marks = new Map<number, HTMLCanvasElement>();
  private readonly jump = byId("jump");
  private readonly switches = [
    { button: byId("prev"), toward: -1, icon: "icon-prev", key: "←" },
    { button: byId("next"), toward: 1, icon: "icon-next", key: "→" },
  ];
  // 요소마다 마지막으로 그린 값
  private readonly drawn = new Map<HTMLElement, string>();
  // 손가락마다 누르고 있는 버튼
  private readonly presses = new Map<number, HTMLElement>();
  private stripWidth = 0;
  private chip = "";
  // 조작 안내의 자리를 고른 판과, 위에 두는가
  private guided: Play | null = null;
  private guideOnTop = false;
  private width = 0;
  private height = 0;
  private inset = { left: 0, top: 0, right: 0, bottom: 0 };
  private tier = measure(1, 1, 1);

  constructor(art: Sprites, runners: Sprites) {
    this.art = art;
    const headsOf = (wide: number) => Array.from({ length: RUNNERS }, (_, look) => art.make(wide, wide, 0, 0, (g, dots) => {
      const { art: sheet, x, y } = runners.named(`${lookOf(look).character}-run-down-0`);
      const size = HEAD.size * runners.dots;
      g.drawImage(sheet, x + HEAD.x * runners.dots, y + HEAD.y * runners.dots, size, size, 0, 0, wide * dots, wide * dots);
    }));
    this.heads = headsOf(ICON);
    this.faces = headsOf(HEAD.size);
    for (const button of [this.jump, ...this.switches.map(({ button }) => button)]) {
      button.addEventListener("pointerdown", (e) => this.presses.set(e.pointerId, button));
    }
    for (const name of ["pointerup", "pointercancel"] as const) window.addEventListener(name, (e) => this.presses.delete(e.pointerId));
  }

  // 왼쪽 열과 오른쪽 열 가운데 넓은 쪽이 창의 끝에서 차지하는 폭(기기의 픽셀). 감춘 버튼은 치지 않는다.
  get column() {
    const { inset, tier: { EDGE, MAP, JUMP_PAD }, u } = this;
    return Math.max(inset.left + (EDGE + MAP) * u, this.jump.hidden ? 0 : inset.right + (EDGE + JUMP_SIZE + 2 * JUMP_PAD) * u);
  }

  // 구경의 안내가 창의 아래 끝에서 차지하는 높이(기기의 픽셀)
  bandBelow(phase: Phase) {
    return phase === "watch" ? this.inset.bottom + (this.tier.EDGE + SWITCH.side) * this.u : 0;
  }

  // 창의 크기(기기의 픽셀)나 DPR이 바뀌면 Board가 부른다.
  fit(width: number, height: number) {
    const safe = getComputedStyle(document.body);
    const inset = (side: "Left" | "Top" | "Right" | "Bottom") => Math.round(parseFloat(safe[`padding${side}`]) * devicePixelRatio);
    this.width = width;
    this.height = height;
    this.inset = { left: inset("Left"), top: inset("Top"), right: inset("Right"), bottom: inset("Bottom") };
    this.tier = measure(width, height, devicePixelRatio);
    const { EDGE, MAP, JUMP_PAD } = this.tier;
    const u = this.u = this.tier.u;
    this.band = this.inset.top + BAND * u;
    this.art.fit(u);
    this.drawn.clear();
    this.marks.clear();
    const left = this.inset.left + EDGE * u;
    const top = this.inset.top + EDGE * u;
    this.size(this.map.canvas, left + MAP_PAD * u, top + MAP_PAD * u, (MAP - 2 * MAP_PAD) * u, (MAP - 2 * MAP_PAD) * u);
    const target = (JUMP_SIZE + 2 * JUMP_PAD) * u;
    this.put(this.jump, this.width - this.inset.right - EDGE * u - target, this.height - this.inset.bottom - EDGE * u - target, target, target);
    this.size(canvasOf("jump-face"), JUMP_PAD * u, JUMP_PAD * u, JUMP_SIZE * u, JUMP_SIZE * u);
    const middle = Math.round(this.width / 2);
    for (const { button, toward } of this.switches) {
      const x = middle + (toward * (SWITCH.face / 2 + GAP) - (toward < 0 ? SWITCH.side : 0)) * u;
      this.put(button, x, this.height - this.bandBelow("watch"), SWITCH.side * u, SWITCH.side * u);
      this.size(button.firstElementChild as HTMLCanvasElement, 0, 0, SWITCH.side * u, SWITCH.side * u);
    }
    byId("hud").style.setProperty("--u", this.css(u));
    const message = byId("message").style;
    message.left = this.css(left + (MAP + GAP) * u);
    message.right = this.css(this.inset.right + EDGE * u);
    message.top = this.css(top);
  }

  // 판이 있을 때 프레임마다 부른다. followed는 따라가는 쪽의 생김새 번호, at은 화면의 걸음, countdown은 출발까지 남은 초, myHeight는 창에서 내 가운데의 높이다.
  draw(play: Play, news: News, phase: Phase, followed: number, at: number, countdown: number, myHeight: number) {
    const waiting = play.aheadSteps === 0;
    this.drawPanel(news.alive);
    this.drawStrip(phase, play.me.rank, news.score, waiting ? `출발 ${countdown}` : news.gain > 0 ? `+${news.gain}` : "");
    this.drawNotices(news.notices);
    this.drawFollow(followed, phase);
    this.drawGuide(play, phase === "run" && waiting, myHeight);
    this.drawJump(Math.floor(JUMP_SIZE * jumpFilled(play.ahead.runners[play.me.id]!, at - play.aheadSteps)));
  }

  // 판이 없을 때 가운데에 놓는 판. 첫 줄이 큰 글이다. null이면 감춘다.
  drawCard(lines: string[] | null) {
    const card = canvasOf("card");
    card.hidden = lines === null;
    if (!lines || this.same(card, lines.join("\n"))) return;
    this.centerPanel(card, lines.map((text, i) => line([[text, INK]], this.u, i === 0 ? BIG : TEXT)));
  }

  // 다시 붙는 중. "…"은 STEP_MS의 여섯 단마다 점 하나씩 는다. now는 밀리초다.
  drawAway(away: boolean, now: number) {
    byId("veil").hidden = !away;
    const card = canvasOf("away");
    const dots = calm.matches ? 3 : (Math.floor(now / (DOT_STEPS * STEP_MS)) % 3) + 1;
    if (!away || this.same(card, `${dots}`)) return;
    const { u } = this;
    const all = line([["…", INK]], u, BIG);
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
    const title = { ...joined([line([["다시 붙는 중", INK]], u, BIG), shown], 0), height: BIG_ROW };
    this.centerPanel(card, [title, line([["붙을 때까지 조작이 먹지 않는다", INK]], u)]);
  }

  // 머리 위의 연승. 판의 캔버스에 1:1로 놓는다.
  mark(streak: number) {
    const made = this.marks.get(streak);
    if (made) return made;
    const { u } = this;
    const digits = [...String(streak)];
    const width = MARK.base + MARK.digit * digits.length;
    const g = layer(width * u, MARK.height * u);
    plate(g, width, MARK.height, u, NIGHT);
    g.drawImage(this.art.named("icon-streak-small").image, 3 * u, 3 * u);
    const left = (MARK.flame + width - MARK.digit * digits.length) / 2;
    digits.forEach((digit, i) => {
      const { width: room, write } = line([[digit, ON_ACTION]], u);
      write(g, (left + MARK.digit * (i + 0.5)) * u - room / 2, (MARK.height / 2) * u);
    });
    this.marks.set(streak, g.canvas);
    return g.canvas;
  }

  private drawPanel(alive: number) {
    const { inset, tier: { EDGE, MAP }, u } = this;
    const canvas = canvasOf("panel");
    if (this.same(canvas, `${alive}`)) return;
    const g = this.panel(canvas, "panel", inset.left + EDGE * u, inset.top + EDGE * u, MAP, MAP + ALIVE_HEIGHT);
    // 지도의 바탕으로 골목이 비치게 비운다.
    const map = (MAP - 2 * MAP_PAD) * u;
    g.clearRect(MAP_PAD * u, MAP_PAD * u, map, map);
    const { width, write } = line([[`${alive}`, VALUE], [`/${RUNNERS}`, INK]], u);
    const left = Math.round((MAP * u - (ICON + COUNT_GAP) * u - width) / 2);
    const middle = MAP + ALIVE_HEIGHT - ALIVE_BELOW;
    g.drawImage(this.art.named("icon-alive").image, left, (middle - ICON / 2) * u);
    write(g, left + (ICON + COUNT_GAP) * u, middle * u);
  }

  // 점수 띠와 그 옆의 자리. 구경하는 동안에는 점수의 앞에 내 등수가 선다.
  private drawStrip(phase: Phase, rank: number | null, score: number, chip: string) {
    const strip = canvasOf("strip");
    const slot = canvasOf("chip");
    strip.hidden = phase === "over";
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

  private drawNotices(notices: Notice[]) {
    const { inset, tier: { EDGE, MAP, notices: most }, u } = this;
    const shown = notices.slice(-most);
    for (const [notice, slip] of this.slips) {
      if (shown.includes(notice)) continue;
      slip.remove();
      this.slips.delete(notice);
      this.drawn.delete(slip);
    }
    shown.forEach((notice, i) => {
      const slip = this.slips.get(notice) ?? document.createElement("canvas");
      if (this.same(slip, `${i}`)) return;
      const y = EDGE + MAP + ALIVE_HEIGHT + GAP + i * (NOTICE.height + NOTICE.gap);
      const g = this.panel(slip, "panel-low", inset.left + EDGE * u, inset.top + y * u, MAP, NOTICE.height);
      const { look, cause } = notice;
      const icon = (name: string) => this.art.named(name);
      const why = typeof cause === "object" ? this.heads[cause.look]! : icon(cause === "exit" ? "icon-exit" : `icon-cause-${cause}`);
      const left = (MAP - 2 * NOTICE.every - ICON) / 2;
      [this.heads[look]!, icon("icon-crash"), why].forEach(({ image }, k) => g.drawImage(image, (left + k * NOTICE.every) * u, NOTICE.top * u));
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
      const g = this.panel(follow, "panel-low", x, this.height - this.bandBelow(phase), SWITCH.face, SWITCH.side);
      g.drawImage(this.faces[followed]!.image, ((SWITCH.face - HEAD.size) / 2) * u, ((SWITCH.side - HEAD.size) / 2) * u);
    }
    for (const { button, toward, icon, key } of this.switches) {
      const picture = button.firstElementChild as HTMLCanvasElement;
      const pressed = this.pressing(button);
      if (!this.same(button, `${pressed} ${keys.matches}`)) this.drawSwitch(picture.getContext("2d")!, pressed, keys.matches ? key : this.art.named(icon));
      if (appears) this.sway(picture, toward);
    }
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
    const g = this.panel(canvas, "panel", Math.round((this.width - wide * u) / 2), Math.round((this.height - high * u) / 2), wide, high);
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

  private frame(g: Pen, name: "panel" | "panel-low" | "button" | "button-pressed", w: number, h: number) {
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
