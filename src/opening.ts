// 여는 화면(DESIGN.md의 "Home")과 비밀방 대기("Private room lobby"). 게임을 받는 동안, 방에 없는 동안, 비밀방이 대기하는 동안 보인다.
import type { Board } from "./board.ts";
import type { Downloads } from "./downloads.ts";
import { calm, type Home, type Hud, type Lobby, type Reason } from "./hud.ts";
import type { Sprites } from "./sprites.ts";
import { COPIED_SECONDS, PROGRESS_AFTER_SECONDS, STEP_MS, VEILS } from "./tuning.ts";

const byId = (id: string) => document.getElementById(id)!;
const buttonOf = (id: string) => byId(id) as HTMLButtonElement;
// 다 받고 그림을 준비하는 잠깐 동안 버튼이 다 찬 것으로 보이지 않게 한다.
const NOT_YET = 0.999;

// 여는 화면에서 고른 것: 시작 버튼, 혼자 하기, 비밀방 만들기, 코드로 들어가기
export type Choice = "start" | "alone" | "make" | "code";

export class Opening {
  shown = false;
  // 대기하는 비밀방에서 방장이 AI를 넣기로 했다.
  withAi = false;
  private readonly board: Board;
  private readonly hud: Hud;
  private readonly art: Sprites;
  private readonly sprites: Sprites;
  private readonly files: Downloads;
  private readonly button = buttonOf("start");
  private readonly begin = buttonOf("begin");
  private readonly field = byId("code") as HTMLInputElement;
  private choose: (choice: Choice) => void = () => {};
  // 버튼의 글. 받는 동안과 들어가는 동안에는 누를 수 없다.
  private label = "";
  private doing: "load" | "wait" | "enter" | "lobby" = "load";
  private reason: Reason | null = null;
  // 코드의 줄에 초점이 있다.
  private typing = false;
  private room: Lobby | null = null;
  // 이때(performance.now())까지 "복사됨"을 보인다.
  private copiedUntil = 0;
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
      const main = this.doing === "lobby" ? this.begin : this.button;
      // 초점이 있는 다른 버튼은 브라우저가 누른다.
      const other = e.target instanceof HTMLButtonElement && e.target !== main && e.target.getClientRects().length > 0;
      if (e.key !== "Enter" || !this.shown || other) return;
      e.preventDefault();
      if (!e.repeat) main.click();
    });
    this.button.onclick = () => this.choose("start");
    buttonOf("alone").onclick = () => this.choose("alone");
    buttonOf("make").onclick = () => this.choose("make");
    this.listenToCode();
    // 스페이스로 누르는 버튼을 담 넘기가 막지 않게 한다.
    byId("lobby").addEventListener("keydown", (e) => {
      if (e.code === "Space") e.stopPropagation();
      // 누르고 있는 Enter가 AI를 켰다 껐다 하지 않게 한다.
      else if (e.repeat) e.preventDefault();
    });
    buttonOf("copy").onclick = () => this.copy();
    buttonOf("ai").onclick = () => (this.withAi = !this.withAi);
    for (const id of ["copy", "ai", "go"]) byId(id).addEventListener("mousedown", (e) => e.preventDefault());
  }

  // 게임이 놓이는 틀에서는 form이 제출되지 않아(sandbox) 키와 버튼을 따로 받는다.
  private listenToCode() {
    const row = byId("codes");
    const { field } = this;
    const type = (typing: boolean) => {
      this.typing = typing;
      this.draw(performance.now());
    };
    const submit = () => {
      if (this.code === "") return field.focus();
      (document.activeElement as HTMLElement).blur();
      this.choose("code");
    };
    // 붙여 넣은 빈칸과 "-", 여섯 글자를 넘은 것을 칸에서 지운다. 글자를 조합하는 동안에 바꾸면 조합이 깨진다.
    const tidy = () => {
      if (field.value !== this.code) field.value = this.code;
    };
    field.addEventListener("input", (e) => {
      if (!(e as InputEvent).isComposing) tidy();
    });
    field.addEventListener("compositionend", tidy);
    row.addEventListener("focusin", () => type(true));
    row.addEventListener("focusout", (e) => type(row.contains(e.relatedTarget as Node | null)));
    // 코드를 쓰는 동안의 키는 코드의 것이다.
    row.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && e.target === field && !e.isComposing && !e.repeat) submit();
    });
    buttonOf("go").onclick = submit;
    buttonOf("to-code").onclick = () => {
      type(true);
      field.focus();
    };
    // 아이폰은 빈 곳을 눌러도 초점이 남는다.
    byId("scrim").onclick = () => field.blur();
  }

  get code() {
    return this.field.value.replace(/[\s-]/g, "").slice(0, 6);
  }

  set code(code: string) {
    this.field.value = code;
  }

  load() {
    this.show("load", "불러오고 있어요");
  }

  enter() {
    this.show("enter", "들어가고 있어요");
  }

  // 누를 때까지 기다린다. 아이폰은 게임 안을 누르기 전까지 1초에 30장만 그리고, click이 그것을 푸는 것으로 확인된 누름이다(#66).
  wait(label: string, reason: Reason | null = null) {
    this.show("wait", label, reason);
    return new Promise<Choice>((go) => {
      this.choose = go;
    });
  }

  // 비밀방이 대기하는 동안 부른다. 새로 대기하거나 방장이 바뀌면 AI는 없음에서 시작한다.
  lobby(room: Lobby) {
    const fresh = !this.shown || this.doing !== "lobby";
    if (fresh) this.copiedUntil = 0;
    if (fresh || !room.host) this.withAi = false;
    this.room = room;
    this.show("lobby", "");
  }

  private async copy() {
    try {
      await navigator.clipboard.writeText(this.room!.link);
      this.copiedUntil = performance.now() + COPIED_SECONDS * 1000;
    } catch (error) {
      console.warn(`링크를 복사하지 못했다: ${error}`);
    }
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
    this.draw(now);
  }

  private draw(now: number) {
    const { board, hud, art, files } = this;
    if (board.fit()) this.drawn = false;
    const lobby = this.doing === "lobby";
    byId("menu").hidden = lobby;
    byId("lobby").hidden = !lobby;
    if (art.has("logo")) {
      this.logoAt ??= now;
      if (this.sprites.has("ground")) this.drawAlley(now);
    }
    const loading = this.doing === "load";
    // 로고, 골목, 버튼의 차례로 보인다.
    const late = this.alleyAt !== null && now - this.logoAt! >= PROGRESS_AFTER_SECONDS * 1000 && art.has("panel");
    const filled = loading ? Math.min(files.part, NOT_YET) : Number(this.doing === "wait");
    const home: Home = { label: !loading || late || this.again ? this.label : null, filled, waits: this.doing === "enter", reason: this.reason, typing: this.typing };
    if (art.has("logo")) hud.drawBrand(home);
    if (lobby) hud.drawLobby(this.room!, this.withAi, now < this.copiedUntil, now);
    else hud.drawHome(home, now);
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
