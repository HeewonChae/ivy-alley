import { Board } from "./board.ts";
import { Controls } from "./controls.ts";
import { Round, RUNNERS } from "./round.ts";
import { Sprites } from "./sprites.ts";
import { CELLS_PER_SECOND, COUNTDOWN_SECONDS, JUMPS_PER_ROUND, RESULT_SECONDS } from "./tuning.ts";

// 한 화면이 이보다 오래 비면(탭을 가림, 잠깐 멈춤) 그동안은 게임도 멈춘 것으로 친다.
const LONGEST_FRAME_SECONDS = 0.1;

// 내가 골목의 위쪽 끝에 있으면 글이 나를 가리지 않게 아래로 내린다.
const MESSAGE_LOW_ABOVE_CELL = 10;

const THINGS = { edge: "골목의 벽", tree: "나무", rock: "바위" };

const byId = (id: string) => document.getElementById(id)!;
const jumpButton = byId("jump");
const board = new Board(byId("board") as HTMLCanvasElement, byId("map") as HTMLCanvasElement, await Sprites.load());

let phase: "countdown" | "run" | "result" = "countdown";
let seconds = 0;
let carried = 0;
let wins = 0;
let round = new Round();
const controls = new Controls(round.me, jumpButton);

function say(headline: string, detail: string) {
  byId("headline").textContent = headline;
  byId("detail").textContent = detail;
  byId("message").classList.toggle("low", round.me.head.y < MESSAGE_LOW_ABOVE_CELL);
}

function showNumbers() {
  byId("left").textContent = `남은 수 ${round.left}/${RUNNERS}`;
  byId("score").textContent = `${wins > 0 ? `${wins}연승 ` : ""}${carried + round.score}점`;
  const { jumps } = round.me;
  byId("pips").replaceChildren(...Array.from({ length: JUMPS_PER_ROUND }, (_, i) => {
    const pip = document.createElement("i");
    pip.className = i < jumps ? "on" : "";
    return pip;
  }));
  jumpButton.classList.toggle("spent", jumps === 0);
}

function enter(next: typeof phase) {
  phase = next;
  document.body.dataset.phase = next;
}

function openRound() {
  carried = round.won ? carried + round.score : 0;
  wins = round.won ? wins + 1 : 0;
  round = new Round();
  controls.follow(round.me);
  board.open(round);
  say("곧 출발", "발밑에 고리가 있는 쪽이 나다. 머리 위 점이 많은 상대일수록 잘한다");
  seconds = 0;
  enter("countdown");
  showNumbers();
}

function closeRound() {
  if (round.won) {
    say("1등!", "점수를 안고 다음 판으로 간다");
  } else {
    const wall = round.me.crashedInto!;
    const what = typeof wall === "string" ? THINGS[wall] : wall === round.me ? "내 담" : "상대의 담";
    say("탈락", `${what}에 부딪혔다`);
  }
  enter("result");
}

function advance() {
  board.step(round, round.advance(controls.next()));
  if (round.ended) closeRound();
  showNumbers();
}

let before = performance.now();
function frame(now: number) {
  const passed = Math.min((now - before) / 1000, LONGEST_FRAME_SECONDS);
  seconds += passed;
  before = now;
  if (phase === "countdown" && seconds >= COUNTDOWN_SECONDS) {
    say("", "");
    seconds = 0;
    enter("run");
  }
  while (phase === "run" && seconds >= 1 / CELLS_PER_SECOND) {
    seconds -= 1 / CELLS_PER_SECOND;
    advance();
  }
  if (phase === "result" && seconds >= RESULT_SECONDS) openRound();
  // 판이 끝나도 마지막 한 칸은 마저 가게 그린다.
  board.draw(round, phase === "countdown" ? 1 : Math.min(seconds * CELLS_PER_SECOND, 1), passed);
  requestAnimationFrame(frame);
}

openRound();
requestAnimationFrame(frame);
