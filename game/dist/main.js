import { Board } from "./board.js";
import { listen } from "./controls.js";
import { COUNTDOWN_TICKS } from "./firm.js";
import { Hud, loadFont } from "./hud.js";
import { News } from "./news.js";
import { RoundPath } from "./path.js";
import { Spectator } from "./spectate.js";
import { Sprites } from "./sprites.js";
import { fallen } from "./trails.js";
import { AWAY_SECONDS, CELLS_PER_SECOND, TICKS_PER_SECOND } from "./tuning.js";
const byId = (id) => document.getElementById(id);
const jumpButton = byId("jump");
// 글이 비면 자리도 비운다.
function say(headline, detail = "") {
    byId("headline").textContent = headline;
    byId("detail").textContent = detail;
    byId("message").hidden = headline === "";
}
function sayState({ play, result, secondsToOpen, away }) {
    if (away)
        say("다시 붙는 중");
    else if (result) {
        const first = result.lines.find(({ rank }) => rank === 1);
        const mine = result.lines.find((line) => line.mine);
        const detail = [`다음 판까지 ${secondsToOpen}초`];
        if (play)
            detail.unshift(`꺾기와 담 넘기 ${play.tally.pressed}번 가운데 ${play.tally.onTime}번 제때`);
        if (mine)
            detail.unshift(`나는 ${mine.rank}등, ${mine.score}점, ${mine.streak}연승`);
        say(first ? `1등 ${first.name}` : "1등이 없다", detail.join("\n"));
    }
    else if (!play || play.next)
        say("다음 판을 기다리는 중");
    else
        say("");
}
function logPlay({ tally, firm, me }, roundTripMs, corrections) {
    const { pressed, onTime, frames, leadSumMs, leadMaxMs, longestTickMs } = tally;
    console.log(`판 누름 ${pressed}, 제때 ${onTime}, 왕복 ${roundTripMs?.toFixed(0)}ms, 앞섬 평균 ${(leadSumMs / frames).toFixed(0)}ms, 앞섬 가장 큼 ${leadMaxMs.toFixed(0)}ms, `
        + `남을 고쳐 그림 ${corrections}, 한 박자 가장 김 ${longestTickMs.toFixed(1)}ms`);
    const { runners } = firm.round;
    const seconds = (steps) => (steps / CELLS_PER_SECOND).toFixed(1);
    const first = runners.find((r) => r.rank === 1);
    // 탈락한 걸음은 버틴 걸음의 다음이다.
    const waited = fallen(me) ? firm.steps - me.steps - 1 : 0;
    console.log(`길이 ${firm.steps}걸음(${seconds(firm.steps)}초), 탈락한 뒤 기다림 ${seconds(waited)}초, `
        + `AI가 버틴 걸음 ${runners.filter((r) => r.skill).map((r) => `${r.skill.name} ${r.steps}`).join(" ")}, 1등 ${first ? (first.skill?.name ?? "사람") : "없음"}`);
}
function logResult({ number, lines }) {
    const texts = lines.map(({ rank, name, score, streak, mine }) => `${rank}등 ${name} ${score}점${streak === null ? "" : ` ${streak}연승`}${mine ? "(나)" : ""}`);
    console.log(`결과 ${number}판: ${texts.join(", ")}`);
}
// 방의 알림을 놓치지 않게, 방을 받은 그 자리에서 부른다.
function start(room, board, hud) {
    const path = new RoundPath(room);
    // 화면에 펼친 판과 콘솔에 적은 결과
    let shown = null;
    let logged = null;
    // 화면의 걸음(실수)
    let at = 0;
    let before = 0;
    // 판이 열리면 있다.
    let spectator;
    let news;
    const letGo = listen(jumpButton, (move) => {
        const { play } = path;
        if (!play || path.away || !fallen(play.me))
            return path.ask(move);
        if (move === 1 || move === 3) {
            spectator.turn(play.firm.round, move === 1 ? 1 : -1);
            // 길게 민 손가락 하나가 상대를 여럿 넘기지 않게 한다.
            letGo();
        }
        return false;
    });
    room.on("tick", () => {
        const { play, result } = path;
        if (play && play !== shown) {
            at = 0;
            jumpButton.hidden = false;
            board.open(play.firm.round, play.me);
            spectator = new Spectator(play.me.id);
            news = new News(play);
            if (before === 0) {
                before = performance.now();
                requestAnimationFrame(frame);
            }
        }
        else if (play && play.firm.steps > board.trails.steps) {
            board.settle(play.firm.round);
            news.settle(performance.now() / 1000);
            if (fallen(play.me) && !jumpButton.hidden) {
                jumpButton.hidden = true;
                // 부딪히지 않으려고 밀던 손가락이 구경할 상대를 바꾸지 않게 한다.
                letGo();
            }
            if (play.next)
                logPlay(play, path.roundTripMs, board.trails.corrections);
        }
        shown = play;
        byId("hud").hidden = !play;
        if (result && result !== logged)
            logResult(result);
        logged = result;
        sayState(path);
    });
    // 다시 붙을 때까지 박자가 오지 않는다.
    room.on("away", () => sayState(path));
    room.on("close", (reason) => {
        byId("hud").hidden = true;
        say("방이 닫혔다", `까닭: ${reason}`);
    });
    function frame(now) {
        requestAnimationFrame(frame);
        const seconds = Math.max(now - before, 0) / 1000;
        before = now;
        const { play, result } = path;
        if (!play)
            return;
        const away = seconds > AWAY_SECONDS;
        at = path.look(now, seconds, away);
        const { round, steps } = play.firm;
        const step = Math.max(Math.floor(at), steps);
        if (play.stale || step !== play.aheadSteps || away)
            board.foresee(round, at, away, (passed) => path.foresee(step, passed));
        spectator.look(round, seconds);
        news.expire(now / 1000);
        // 끊기면 그 자리에 글 상자가 뜬다.
        const phase = result || path.away ? "over" : !fallen(play.me) ? "run" : news.fresh ? "out" : "watch";
        board.draw({ ahead: play.ahead, firm: round, me: play.me.id, target: spectator.target, phase, at }, seconds);
        const ticks = (room.syncTick - play.opensAt) & 65535;
        const countdown = Math.max(Math.ceil((COUNTDOWN_TICKS - ticks) / TICKS_PER_SECOND), 1);
        hud.draw(play, news, phase, round.runners[spectator.target].look, at, countdown, board.heightOf(play.me.id, at));
    }
    window.render_game_to_text = () => {
        const { play, result, secondsToOpen } = path;
        return JSON.stringify({
            me: room.me,
            round: play?.number ?? null,
            steps: play?.firm.steps ?? 0,
            ended: play?.firm.round.ended ?? false,
            target: play ? spectator.target : null,
            runners: play?.firm.round.runners.map(({ seat, look, x, y, dir, inAir, cooldown, rank, score, streak }) => ({ seat, look, x, y, dir, inAir, cooldown, rank, score, streak })) ?? [],
            result,
            secondsToOpen,
            // 화면이 그리는 앞선 판
            at,
            drawn: play?.ahead.runners.map(({ id, x, y, dir, cooldown, rank }) => ({ ...board.trails.place(id, at), cell: [x, y], dir, cooldown, rank })) ?? [],
        });
    };
}
const [sprites, art] = await Promise.all([Sprites.load("sprites"), Sprites.load("ui"), loadFont()]);
const hud = new Hud(art, sprites);
const board = new Board(byId("board"), hud, sprites);
if (window.forkomos) {
    const opened = await window.forkomos.rooms.match({ ticks: true });
    if (opened.ok)
        start(opened.room, board, hud);
    else
        say("방에 들어갈 수 없다", `까닭: ${opened.reason}`);
}
else {
    say("방에 들어갈 수 없다", "방의 스크립트(sdk/v1.js)가 없다");
}
