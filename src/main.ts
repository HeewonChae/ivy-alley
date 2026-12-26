import { Board } from "./board.ts";
import { listen } from "./controls.ts";
import { RoundPath, type RoomLike } from "./path.ts";
import type { Runner } from "./round.ts";
import { Sprites } from "./sprites.ts";
import { CELLS_PER_SECOND, JUMPS_PER_ROUND } from "./tuning.ts";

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

function showJumps(jumps: number) {
  byId("pips").replaceChildren(...Array.from({ length: JUMPS_PER_ROUND }, (_, i) => {
    const pip = document.createElement("i");
    pip.className = i < jumps ? "on" : "";
    return pip;
  }));
  jumpButton.classList.toggle("spent", jumps === 0);
}

function sayBeforeRound({ late, secondsToOpen }: RoundPath) {
  if (late) say("이 판에는 설 수 없다", "이미 열린 판이다. 이 게임의 창을 모두 닫고 다시 열면 새 판이 열린다");
  else if (secondsToOpen === null) say("판을 기다리는 중");
  else say(`${secondsToOpen}초 뒤에 판이 열린다`, "그 전에 다른 창에서도 열면 같은 판에 선다");
}

function sayInRound(path: RoundPath, me: Runner) {
  const { round, steps } = path.firm!;
  if (round.ended) say(me.rank === 1 ? "1등!" : "판이 끝났다", `${me.rank}등. 이 게임의 창을 모두 닫고 다시 열면 새 판이 열린다`);
  else if (me.rank !== null) say("탈락", "판이 끝날 때까지 이어진다");
  else if (steps === 0) say("곧 출발", "방향키나 밀기로 꺾고, 스페이스나 버튼으로 담을 넘는다");
  else say("");
}

// 방의 알림을 놓치지 않게, 방을 받은 그 자리에서 부른다.
function play(room: RoomLike, board: Board) {
  const path = new RoundPath(room);
  // 판이 열리기 전에는 null
  let running: Runner[] | null = null;
  let steps = 0;
  let steppedAt = 0;
  listen(jumpButton, (move) => path.ask(move));
  sayBeforeRound(path);

  room.on("tick", () => {
    const { firm } = path;
    if (!firm) return sayBeforeRound(path);
    const { round } = firm;
    if (!running) {
      board.open(round, path.me);
      requestAnimationFrame(frame);
    } else if (firm.steps > steps) {
      steps = firm.steps;
      steppedAt = performance.now();
      board.step(running);
    } else return;
    running = round.runners.filter((r) => r.rank === null || r.rank === 1);
    sayInRound(path, path.me);
    showJumps(path.me.jumps);
  });

  let before = performance.now();
  function frame(now: number) {
    const progress = steps === 0 ? 1 : Math.min(Math.max(((now - steppedAt) / 1000) * CELLS_PER_SECOND, 0), 1);
    board.draw(path.firm!.round, path.me, progress, (now - before) / 1000);
    before = now;
    requestAnimationFrame(frame);
  }

  window.render_game_to_text = () => JSON.stringify({
    me: room.me,
    steps,
    ended: path.firm?.round.ended ?? false,
    runners: path.firm?.round.runners.map(({ seat, x, y, dir, inAir, jumps, rank }) => ({ seat, x, y, dir, inAir, jumps, rank })) ?? [],
  });
}

const board = new Board(byId("board") as HTMLCanvasElement, byId("map") as HTMLCanvasElement, await Sprites.load());
if (window.forkomos) {
  const opened = await window.forkomos.rooms.match({ ticks: true });
  if (opened.ok) play(opened.room, board);
  else say("방에 들어갈 수 없다", `까닭: ${opened.reason}`);
} else {
  say("방에 들어갈 수 없다", "방의 스크립트(sdk/v1.js)가 없다");
}
