import { Board } from "./board.ts";
import { listen } from "./controls.ts";
import { RoundPath, type RoomLike } from "./path.ts";
import { JUMP_COOLDOWN_STEPS } from "./round.ts";
import { Spectator } from "./spectate.ts";
import { Sprites } from "./sprites.ts";
import { fallen } from "./trails.ts";
import { AWAY_SECONDS } from "./tuning.ts";

type Opened = { ok: true; room: RoomLike } | { ok: false; reason: string };
declare global {
  interface Window {
    // 방의 스크립트(sdk/v1.js)가 붙인다. 그 파일이 없으면 없다.
    forkomos?: { rooms: { match(options: { ticks: true }): Promise<Opened> } };
    // 브라우저 점검이 읽는다.
    render_game_to_text: () => string;
  }
}

const byId = (id: string) => document.getElementById(id)!;
const jumpButton = byId("jump");

// 글이 비면 자리도 비운다.
function say(headline: string, detail = "") {
  byId("headline").textContent = headline;
  byId("detail").textContent = detail;
  byId("message").hidden = headline === "";
}

function showCooldown(steps: number) {
  jumpButton.classList.toggle("cooling", steps > 0);
  jumpButton.style.setProperty("--filled", `${100 - (steps / JUMP_COOLDOWN_STEPS) * 100}%`);
}

function sayBeforeRound({ late, secondsToOpen }: RoundPath) {
  if (late) say("이 판에는 설 수 없다", "이미 열린 판이다. 이 게임의 창을 모두 닫고 다시 열면 새 판이 열린다");
  else if (secondsToOpen === null) say("판을 기다리는 중");
  else say(`${secondsToOpen}초 뒤에 판이 열린다`, "그 전에 다른 창에서도 열면 같은 판에 선다");
}

function sayInRound(path: RoundPath) {
  const { round } = path.firm!;
  const { rank } = path.me;
  const { pressed, onTime } = path.tally;
  if (round.ended) {
    say(rank === 1 ? "1등!" : "판이 끝났다", `${rank}등. 꺾기와 담 넘기 ${pressed}번 가운데 ${onTime}번 제때\n이 게임의 창을 모두 닫고 다시 열면 새 판이 열린다`);
  } else if (rank !== null) say("탈락", "판이 끝날 때까지 이어진다");
  else if (path.aheadSteps === 0) say("곧 출발", "방향키나 밀기로 꺾고, 스페이스나 버튼으로 담을 넘는다");
  else say("");
}

function logRound({ tally, roundTripMs }: RoundPath, corrections: number) {
  const { pressed, onTime, frames, leadSumMs, leadMaxMs, longestTickMs } = tally;
  console.log(
    `판 누름 ${pressed}, 제때 ${onTime}, 왕복 ${roundTripMs?.toFixed(0)}ms, 앞섬 평균 ${(leadSumMs / frames).toFixed(0)}ms, 앞섬 가장 큼 ${leadMaxMs.toFixed(0)}ms, `
    + `남을 고쳐 그림 ${corrections}, 한 박자 가장 김 ${longestTickMs.toFixed(1)}ms`,
  );
}

// 방의 알림을 놓치지 않게, 방을 받은 그 자리에서 부른다.
function play(room: RoomLike, board: Board) {
  const path = new RoundPath(room);
  // 화면의 걸음(실수)
  let at = 0;
  let before = 0;
  // 판이 열리면 있다.
  let spectator: Spectator;
  const letGo = listen(jumpButton, (move) => {
    if (!path.firm || !fallen(path.me)) return path.ask(move);
    if (move === 1 || move === 3) {
      spectator.turn(path.firm.round, move === 1 ? 1 : -1);
      // 길게 민 손가락 하나가 상대를 여럿 넘기지 않게 한다.
      letGo();
    }
    return false;
  });
  sayBeforeRound(path);

  room.on("tick", () => {
    const { firm } = path;
    if (!firm) return sayBeforeRound(path);
    if (before === 0) {
      board.open(firm.round, path.me);
      spectator = new Spectator(path.me.id);
      before = performance.now();
      requestAnimationFrame(frame);
    } else if (firm.steps > board.trails.steps) {
      board.settle(firm.round);
      if (fallen(path.me) && !jumpButton.hidden) {
        jumpButton.hidden = true;
        // 부딪히지 않으려고 밀던 손가락이 구경할 상대를 바꾸지 않게 한다.
        letGo();
      }
      if (firm.round.ended) logRound(path, board.trails.corrections);
    }
  });

  function frame(now: number) {
    const seconds = Math.max(now - before, 0) / 1000;
    before = now;
    const away = seconds > AWAY_SECONDS;
    at = path.look(now, seconds, away);
    const { round, steps } = path.firm!;
    const step = Math.max(Math.floor(at), steps);
    if (path.stale || step !== path.aheadSteps || away) {
      board.foresee(round, at, away, (passed) => path.foresee(step, passed));
      sayInRound(path);
      showCooldown(path.ahead.runners[path.me.id]!.cooldown);
    }
    spectator.look(round, seconds);
    board.draw({ ahead: path.ahead, firm: round, me: path.me.id, target: spectator.target, at }, seconds);
    requestAnimationFrame(frame);
  }

  window.render_game_to_text = () => JSON.stringify({
    me: room.me,
    steps: path.firm?.steps ?? 0,
    ended: path.firm?.round.ended ?? false,
    target: path.firm ? spectator.target : null,
    runners: path.firm?.round.runners.map(({ seat, x, y, dir, inAir, cooldown, rank }) => ({ seat, x, y, dir, inAir, cooldown, rank })) ?? [],
    // 화면이 그리는 앞선 판
    at,
    drawn: path.firm ? path.ahead.runners.map(({ id, x, y, dir, cooldown, rank }) => ({ ...board.trails.place(id, at), cell: [x, y], dir, cooldown, rank })) : [],
  });
}

const board = new Board(byId("board") as HTMLCanvasElement, byId("map") as HTMLCanvasElement, jumpButton, await Sprites.load());
if (window.forkomos) {
  const opened = await window.forkomos.rooms.match({ ticks: true });
  if (opened.ok) play(opened.room, board);
  else say("방에 들어갈 수 없다", `까닭: ${opened.reason}`);
} else {
  say("방에 들어갈 수 없다", "방의 스크립트(sdk/v1.js)가 없다");
}
