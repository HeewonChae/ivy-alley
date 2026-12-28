// 여는 화면(DESIGN.md의 "Home"). 게임을 받는 동안과 방에 없는 동안 보인다.
import type { Board } from "./board.ts";
import type { Downloads } from "./downloads.ts";
import { calm, type Hud, type Reason } from "./hud.ts";
import type { Sprites } from "./sprites.ts";
import { PROGRESS_AFTER_SECONDS, STEP_MS, VEILS } from "./tuning.ts";

const byId = (id: string) => document.getElementById(id)!;
// 다 받고 그림을 준비하는 잠깐 동안 버튼이 다 찬 것으로 보이지 않게 한다.
const NOT_YET = 0.999;

export class Opening {
  shown = false;
  private readonly board: Board;
  private readonly hud: Hud;
  private readonly art: Sprites;
  private readonly sprites: Sprites;
  private readonly files: Downloads;
  private readonly button = byId("start");
  private readonly alone = byId("alone");
  // 버튼의 글. 받는 동안과 들어가는 동안에는 누를 수 없다.
  private label = "";
  private doing: "load" | "wait" | "enter" = "load";
  private reason: Reason | null = null;
  // 눌러서 다시 받는 중이다.
  private again = false;
  // 로고와 골목이 처음 보인 때(밀리초)
  private logoAt: number | null = null;
  private alleyAt: number | null = null;
  // 판의 캔버스에 빈 골목이 그려져 있다.
  private drawn = false;

  constructor(board: Board, hud: Hud, art: Sprites, sprites: Sprites, files: Downloads) {
    this.board = board;
    this.hud = hud;
    this.art = art;
    this.sprites = sprites;
    this.files = files;
    window.addEventListener("keydown", (e) => {
      // 초점이 있는 "혼자 하기"는 브라우저가 누른다.
      if (e.key !== "Enter" || !this.shown || (e.target === this.alone && !this.alone.hidden)) return;
      e.preventDefault();
      if (!e.repeat) this.button.click();
    });
  }

  load() {
    this.show("load", "불러오고 있어요");
  }

  enter() {
    this.show("enter", "들어가고 있어요");
  }

  // 누를 때까지 기다리고, "혼자 하기"를 눌렀으면 참을 돌려준다. 아이폰은 게임 안을 누르기 전까지 1초에 30장만 그리고, click이 그것을 푸는 것으로 확인된 누름이다(#66).
  wait(label: string, reason: Reason | null = null) {
    this.show("wait", label, reason);
    return new Promise<boolean>((go) => {
      this.button.onclick = () => go(false);
      this.alone.onclick = () => go(true);
    });
  }

  hide() {
    this.shown = false;
    byId("opening").hidden = true;
  }

  private show(doing: Opening["doing"], label: string, reason: Reason | null = null) {
    this.again = doing === "load" && this.doing === "wait";
    this.doing = doing;
    this.label = label;
    this.reason = reason;
    if (this.shown) return;
    this.shown = true;
    this.drawn = false;
    byId("opening").hidden = false;
    requestAnimationFrame((now) => this.frame(now));
  }

  private frame(now: number) {
    if (!this.shown) return;
    requestAnimationFrame((next) => this.frame(next));
    const { board, hud, art, files } = this;
    if (board.fit()) this.drawn = false;
    if (art.has("logo")) {
      hud.drawLogo();
      this.logoAt ??= now;
      if (this.sprites.has("ground")) this.drawAlley(now);
    }
    const loading = this.doing === "load";
    // 로고, 골목, 버튼의 차례로 보인다.
    const late = this.alleyAt !== null && now - this.logoAt! >= PROGRESS_AFTER_SECONDS * 1000 && art.has("panel");
    const filled = loading ? Math.min(files.part, NOT_YET) : Number(this.doing === "wait");
    hud.drawStart(!loading || late || this.again ? this.label : null, filled, this.doing === "enter", this.reason, now);
  }

  private drawAlley(now: number) {
    this.alleyAt ??= now;
    const step = calm.matches ? VEILS.length : Math.floor((now - this.alleyAt) / STEP_MS);
    byId("scrim").style.opacity = `${VEILS[Math.min(step, VEILS.length - 1)]}`;
    if (this.drawn) return;
    this.board.drawEmpty();
    this.drawn = true;
  }
}
