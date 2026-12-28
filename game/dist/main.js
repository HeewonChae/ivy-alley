import { Board } from "./board.js";
import { listen } from "./controls.js";
import { Cues, Quiet, secondsToBeat } from "./cues.js";
import { Downloads } from "./downloads.js";
import { controlsText, Hud, whyText } from "./hud.js";
import { bestWith, News } from "./news.js";
import { Opening } from "./opening.js";
import { RoundPath } from "./path.js";
import { closedText, isGone, refusedText } from "./reasons.js";
import { SoloRoom } from "./solo.js";
import { Speaker } from "./speaker.js";
import { firstOf, Spectator } from "./spectate.js";
import { Sprites } from "./sprites.js";
import { fallen } from "./trails.js";
import { AWAY_SECONDS, CELLS_PER_SECOND, EXIT_ARM_SECONDS } from "./tuning.js";
const byId = (id) => document.getElementById(id);
const jumpButton = byId("jump");
const soloButton = byId("solo");
// 음악의 첫 박을 이만큼 앞서 예약한다. 프레임이 이보다 늦으면 다음 박에 둔다.
const MUSIC_AHEAD_SECONDS = 0.1;
const INTO_NEW = "버튼을 누르면 새 방에 들어가요";
// 이 방문의 내 최고 점수
let best = 0;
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
// 방의 알림을 놓치지 않게, 방을 받은 그 자리에서 부른다. 방이 닫히면 듣기와 그리기를 모두 멈춘다. gate는 비밀방에만 있다.
function start(room, gate = null) {
    const over = new AbortController();
    const { signal } = over;
    const path = new RoundPath(room, undefined, (watching) => {
        const { round, steps } = watching.firm;
        if (steps === 0) {
            // 지난 소리와 효과를 내지 않는다.
            quiet.begin();
            endRun();
            if (watching.number !== lowIn)
                speaker.lowerMusic(false);
            board.open(round, null);
        }
        else
            board.settle(round, watching.gone);
        // 따라잡는 동안에는 아직 화면의 판이 아니다.
        if (watching === shown)
            news.settle(performance.now() / 1000);
    }, gate !== null);
    // 화면에 펼친 판과 콘솔에 적은 결과
    let shown = null;
    let logged = null;
    // 내가 탈락해 음악을 줄인 판의 번호
    let lowIn = null;
    // 화면의 걸음(실수)
    let at = 0;
    let before = performance.now();
    // 판이 열리면 있다.
    let spectator;
    let news;
    let cues;
    const quiet = new Quiet();
    const solo = room instanceof SoloRoom ? room : null;
    // 방이 없는 곳에는 돌아갈 방도 없다.
    const canLeave = window.forkomos !== undefined;
    // 이때(performance.now())까지 또 누르면 처음 화면으로 간다.
    let armedUntil = 0;
    const letGo = listen(jumpButton, (move) => {
        const { seen } = path;
        if (!seen || path.away || (seen.me && !fallen(seen.me)))
            return path.ask(move);
        if (move === 1 || move === 3) {
            spectator.turn(seen.firm.round, move === 1 ? 1 : -1);
            // 길게 민 손가락 하나가 상대를 여럿 넘기지 않게 한다.
            letGo();
        }
        return false;
    }, signal);
    // 내가 탈락하거나 결과가 보이거나 지켜보기 시작하면 부른다.
    const endRun = () => {
        if (jumpButton.hidden)
            return;
        jumpButton.hidden = true;
        // 부딪히지 않으려고 밀던 손가락이 구경할 상대를 바꾸지 않게 한다.
        letGo();
    };
    // 버튼에서 시작한 손가락과 버튼을 누르는 키는 버튼의 것이다. 뛰는 동안의 스페이스만 담 넘기다(DESIGN.md의 "Input").
    const listenTo = (button, press) => {
        button.addEventListener("pointerdown", (e) => {
            e.stopPropagation();
            letGo(e.pointerId);
            if (e.button === 0)
                press();
        }, { signal });
        // 다른 손가락이 닿아 있으면 브라우저가 click을 보내지 않는다. 그래서 여기서는 키보드의 것만 받는다.
        button.addEventListener("click", (e) => {
            if (e.detail === 0)
                press();
        }, { signal });
        button.addEventListener("mousedown", (e) => e.preventDefault(), { signal });
        button.addEventListener("keydown", (e) => {
            const running = path.play && !jumpButton.hidden;
            if (e.code === "Space" && !button.hidden && !running)
                e.stopPropagation();
            else if (e.repeat)
                e.preventDefault();
        }, { signal });
    };
    byId("begin").onclick = () => path.start();
    listenTo(byId("sound"), () => speaker.toggle());
    for (const [id, by] of [["prev", -1], ["next", 1]]) {
        const button = byId(id);
        listenTo(button, () => {
            if (path.seen && !path.away && !button.hidden)
                spectator.turn(path.seen.firm.round, by);
        });
    }
    if (solo) {
        const press = () => {
            if (!canLeave)
                return;
            const now = performance.now();
            if (now < armedUntil)
                solo.leave();
            else
                armedUntil = now + EXIT_ARM_SECONDS * 1000;
        };
        listenTo(soloButton, press);
        window.addEventListener("keydown", (e) => {
            // 초점이 있는 버튼은 브라우저가 누른다. 담 넘기는 Enter로 누르지 않으므로 치지 않는다.
            const focused = e.target instanceof HTMLButtonElement && e.target !== jumpButton && e.target.getClientRects().length > 0;
            if (e.key === "Enter" && !e.repeat && !focused && !soloButton.hidden)
                press();
        }, { signal });
    }
    // 판을 보이거나 감춘다. 판이 없으면 민바닥이 옛 판을 가린다. 방의 무엇을 보일지 정해질 때까지는 여는 화면을 그대로 둔다.
    const show = () => {
        const { lobby, seen, result, late } = path;
        if (gate && lobby)
            opening.lobby({ host: lobby === "host", people: room.players.length, capacity: gate.capacity, code: gate.code, link: gate.link });
        if (seen || result || late)
            opening.hide();
        if (opening.shown)
            return;
        byId("hud").hidden = !seen;
        byId("ground").hidden = seen !== null;
    };
    room.on("tick", () => {
        quiet.tick(performance.now() / 1000);
        const { play, seen, result } = path;
        if (seen && seen !== shown) {
            at = 0;
            if (play) {
                jumpButton.hidden = false;
                speaker.lowerMusic(false);
                board.open(play.firm.round, play.me);
            }
            spectator = new Spectator(play ? play.me.id : firstOf(seen.firm.round, room.me, seen.gone));
            news = new News(seen);
            cues = new Cues(board.trails, news, (sound) => {
                if (quiet.over(performance.now() / 1000))
                    speaker.play(sound);
            });
        }
        else if (play && play.firm.steps > board.trails.steps) {
            const now = performance.now() / 1000;
            board.settle(play.firm.round, play.gone);
            news.settle(now);
            if (fallen(play.me)) {
                endRun();
                speaker.lowerMusic(true);
                lowIn = play.number;
            }
            if (play.next)
                logPlay(play, path.roundTripMs, board.trails.corrections);
        }
        shown = seen;
        if (result && result !== logged) {
            logResult(result);
            best = bestWith(result, best);
        }
        logged = result;
        show();
    });
    // 다음 박자를 기다리면 그동안 옛 판이 보인다.
    room.on("resync", show);
    room.on("close", (reason) => {
        over.abort();
        speaker.stop();
        byId("hud").hidden = byId("ground").hidden = soloButton.hidden = true;
        hud.drawResult(null, false, best, 0);
        hud.drawSound(speaker.on, false);
        hud.drawAway(false, 0);
        if (reason === "left")
            return void home();
        const why = closedText(reason);
        if (gate && !isGone(reason)) {
            back = gate.code;
            home("다시 들어가기", { title: "방에서 나왔어요", why, next: "버튼을 누르면 있던 비밀방에 다시 들어가요", alone: true });
        }
        else
            home("다시 들어가기", { title: "방이 닫혔어요", why, next: gate ? "친구와 하려면 비밀방을 다시 만들어 주세요" : INTO_NEW, alone: true });
    });
    function frame(now) {
        if (signal.aborted)
            return;
        requestAnimationFrame(frame);
        const seconds = Math.max(now - before, 0) / 1000;
        before = now;
        if (seconds > AWAY_SECONDS)
            quiet.begin();
        show();
        hud.drawAway(path.away, now, opening.shown ? "연결되면 방으로 돌아가요" : "연결되면 다음 판부터 함께 달려요");
        if (opening.shown)
            return;
        const result = drawPlay(now, seconds);
        const { play, seen, away } = path;
        hud.drawCard(seen || result || away ? null : ["다음 판을 기다리고 있어요", solo ? "곧 새 판이 열려요" : "지금 판이 끝나면 함께 출발해요", controlsText()]);
        hud.drawResult(result, play !== null, best, path.ticksToOpen(now));
        const alone = solo !== null && hud.drawSolo(canLeave, now < armedUntil, result && play !== null);
        hud.drawSound(speaker.on, !alone);
    }
    // 보일 결과를 돌려준다. 마지막 탈락의 효과가 다 보이고, 지켜보던 판이면 결과가 닿을 때까지는 없다.
    function drawPlay(now, seconds) {
        const { seen } = path;
        if (!seen) {
            board.fit();
            speaker.startMusic(now);
            return path.result;
        }
        const away = seconds > AWAY_SECONDS;
        at = path.look(now, seconds, away);
        const wait = secondsToBeat(path.stepAt(seen, now));
        if (wait < MUSIC_AHEAD_SECONDS)
            speaker.startMusic(now + wait * 1000);
        const { me, firm: { round, steps } } = seen;
        const step = Math.max(Math.floor(at), steps);
        if (seen.stale || step !== seen.aheadSteps || away)
            board.foresee(round, at, away, (passed) => path.foresee(step, passed));
        board.look(at, now / 1000, quiet.over(now / 1000));
        const settling = round.ended && (!path.result || board.crashing(now / 1000));
        const result = settling ? null : path.result;
        if (result)
            endRun();
        if (!settling) {
            spectator.look(round, seconds);
            news.expire(now / 1000);
        }
        const countdown = path.secondsToStart(now);
        cues.look(seen, at, countdown, spectator.target);
        const phase = result ? "over" : me && !fallen(me) ? "run" : news.fresh ? "out" : "watch";
        const why = news.explains(now / 1000) && !result ? whyText(path.cameBack) : null;
        const { target } = spectator;
        board.draw({ ahead: seen.ahead, firm: round, me: me && me.id, target, phase, explained: why !== null, at, now: now / 1000 }, seconds);
        hud.draw(seen, news, phase, round.runners[target].look, why, at, countdown, board.heightOf(target, at));
        return result;
    }
    show();
    requestAnimationFrame(frame);
    window.render_game_to_text = () => {
        const { seen, watching, result, secondsToOpen } = path;
        return JSON.stringify({
            // 지켜보는 판에는 내 캐릭터가 없다.
            me: watching ? null : room.me,
            round: seen?.number ?? null,
            steps: seen?.firm.steps ?? 0,
            ended: seen?.firm.round.ended ?? false,
            target: seen ? spectator.target : null,
            runners: seen?.firm.round.runners.map(({ seat, look, x, y, dir, inAir, cooldown, rank, score, streak }) => ({ seat, look, x, y, dir, inAir, cooldown, rank, score, streak })) ?? [],
            result,
            secondsToOpen,
            // 화면이 그리는 앞선 판
            at,
            drawn: seen?.ahead.runners.map(({ id, x, y, dir, cooldown, rank }) => ({ ...board.trails.place(id, at), cell: [x, y], dir, cooldown, rank })) ?? [],
        });
    };
}
const speaker = new Speaker();
window.addEventListener("keydown", (e) => {
    if (e.code === "KeyM" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey)
        speaker.toggle();
});
const art = new Sprites();
const sprites = new Sprites();
const hud = new Hud(art, window.forkomos !== undefined);
const board = new Board(byId("board"), hud, sprites);
const files = new Downloads();
const opening = new Opening(board, hud, art, sprites, files);
// 시작 버튼이 데려갈 비밀방의 코드: 초대받은 방이나 끊겨 나온 방. 무엇이든 고르면 비운다.
let back = window.forkomos?.rooms.invited() ?? null;
await loadAll();
speaker.loadMusic();
await home();
// 새로 고치면 앞의 누름이 사라지므로 그 자리에서 다시 받는다.
async function loadAll() {
    opening.load();
    try {
        const font = await load();
        // 받는 중의 글이 도중에 바뀌지 않게 다 받은 뒤에 쓴다. 받지 못하면 기기의 글꼴로 간다.
        if (font)
            document.fonts.add(font);
    }
    catch (error) {
        console.warn(`그림을 받지 못했다: ${error}`);
        await opening.wait("다시 받기", { title: "그림을 받지 못했어요", next: "인터넷 연결을 확인하고 다시 받아 주세요" });
        await loadAll();
    }
}
// 여는 화면에 보일 것부터 받는다. 효과음은 기다리지 않는다.
async function load() {
    const describe = (to, name) => files.take(`sprites/${name}.json`, async (file) => to.describe(JSON.parse(await file.text())));
    const sheet = (to, file) => files.take(`sprites/${file}`, async (blob) => to.unpack(file, await createImageBitmap(blob)));
    const logo = files.take("sprites/logo.png", async (file) => art.single("logo", await createImageBitmap(file)));
    await Promise.all([logo, describe(art, "ui"), describe(sprites, "sprites")]);
    await Promise.all([sheet(art, "ui.png"), sheet(sprites, "terrain.png")]);
    speaker.load();
    const font = files.take("fonts/Pretendard-SemiBold.woff2", async (file) => new FontFace("Pretendard", await file.arrayBuffer(), { weight: "600" }).load())
        .catch((error) => console.warn(`글꼴을 받지 못했다: ${error}`));
    await Promise.all(sprites.sheets.map((file) => sheet(sprites, file)));
    return font;
}
// 방에 없는 동안. 스스로 다시 들어가지 않는다: 같은 계정의 두 창이 서로를 끝없이 밀어낸다.
async function home(label = "게임 참여", reason = null) {
    const choice = await opening.wait(label, reason);
    opening.enter();
    const known = choice === "start" ? await back : null;
    back = null;
    const rooms = window.forkomos?.rooms;
    if (!rooms || choice === "alone")
        return start(new SoloRoom());
    const code = choice === "code" ? opening.code : known;
    // 들어가지 못하면 고쳐 쓰거나 다시 해 볼 수 있게 칸에 남긴다.
    opening.code = code ?? "";
    const options = { ticks: true };
    const opened = await (code !== null ? rooms.join(code, options) : choice === "make" ? rooms.create(options) : rooms.match(options));
    if (opened.ok)
        return start(opened.room, code !== null || choice === "make" ? opened.room : null);
    console.warn(`방에 들어가지 못했다: ${opened.reason}`);
    const lost = known !== null && (opened.reason === "not_found" || opened.reason === "invalid");
    return home("다시 들어가기", { title: "방에 들어가지 못했어요", why: lost ? "그 비밀방이 없어졌어요" : refusedText(opened.reason), next: INTO_NEW, alone: true });
}
