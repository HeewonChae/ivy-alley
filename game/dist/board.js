// 골목과 지도를 그린다. 바닥과 그림자를 깐 뒤 맵의 위 줄부터 아래 줄로 그려, 아래 줄에 선 것이 위 줄을 가린다.
import { ahead } from "./round.js";
import { lookOf, SHADOW, SUN } from "./sprites.js";
import { fallen, Trails } from "./trails.js";
import { COVER_STEP_SECONDS, COVER_STEPS, GRID_CELLS, MAP_SHOWS_WALLS, VIEW_CELLS, VIEW_LEAD_CELLS, VIEW_LEAD_SECONDS, WALL_RISES_AFTER_CELLS, } from "./tuning.js";
// 한 칸의 점. 화면에서는 이 점의 정수 배로만 커진다.
const CELL = 24;
// 골목 밖에 그려 두는 숲의 두께(칸)
const OUTSIDE_CELLS = 8;
const SIZE = (GRID_CELLS + OUTSIDE_CELLS * 2) * CELL;
const ALLEY = GRID_CELLS * CELL;
// 맵의 벽까지 한 겹 두른 한 줄
const ROW = GRID_CELLS + 2;
// 위쪽 끝에서는 집이 다 보이고 아래쪽 끝에서는 울타리의 윗부분이 보인다(칸).
const SEEN_ABOVE_CELLS = 4;
const SEEN_BELOW_CELLS = 0.5;
const HOUSES = ["house-ivy", "house-florist", "house-florist", "house-ivy"];
const HOUSE_SHADOW = 17;
// 땅에서는 이만큼 내려 그려, 바로 아래 칸의 담이 다리를 가려 그 뒤로 달리는 것으로 보이게 한다.
const DROP = 5;
// 담 하나의 그림(32점)보다 발이 높이 떠야 담 위를 걷는 것으로 보이지 않는다.
const LIFT = 30;
const WALL_EAVES = 9;
// 담이 위 칸을 덮는 높이와, 발이 칸의 아래 끝에서 떨어진 만큼
const WALL_OVERLAP = 8;
const FOOT = 3;
// 나무와 바위가 위 칸을 덮는 높이
const THING_OVERLAP = 12;
// 고리의 가운데에서 뒤쪽 끝까지
const RING_BACK = 9;
// 떠 있는 쪽의 바로 밑에 지는 그림자
const AIR_SHADE = { width: 22, height: 8, dark: 0.5 };
// 코드로 그리는 표시(점, 화살표, X)의 굵은 픽셀 하나
const MARK = 3;
const OUTLINE = "#2b1d18";
const CREAM = "#fff6dc";
// 구경할 상대를 옮길 때 판을 가리는 색
const NIGHT = "#2b1d18";
// 열 색이 모두 갈리는 바탕. 비치게 두면 검은 캐릭터가 묻힌다.
const MAP_GROUND = "#0e120c";
const NO_LEAD = { x: 0, y: 0 };
// 칸의 가운데에서 그림의 기준점까지, 그리고 고리와 떠 있는 쪽의 그림자가 놓이는 발밑까지의 점
const bodyBelow = (up) => CELL / 2 + DROP * (1 - up) - LIFT * up;
const footBelow = (up) => CELL / 2 - FOOT + DROP * (1 - up) - WALL_OVERLAP * up;
const indexOf = (cell) => (cell.y + 1) * ROW + cell.x + 1;
const layer = (width = 0, height = width) => Object.assign(document.createElement("canvas"), { width, height }).getContext("2d");
export class Board {
    screen;
    map;
    jump;
    sprites;
    // 담 하나가 가림막에 지는 그림자
    blockShade = layer(CELL + Math.round(WALL_EAVES * SUN.x), CELL + Math.round(WALL_EAVES * SUN.y));
    airShade = layer(AIR_SHADE.width, AIR_SHADE.height);
    // 바닥, 집, 골목 밖의 숲
    ground = layer(SIZE);
    // 골목에 지는 그림자를 한 색으로 모은 가림막. 겹쳐도 짙어지지 않게 바닥에 한 번만 곱한다.
    shade = layer(ALLEY);
    // 가림막에 달리는 쪽의 그림자까지 더한 이번 프레임의 것
    shadeNow = layer();
    // 칸마다 서 있는 담, 나무, 바위, 맵의 벽
    cells = [];
    crosses = [];
    // 판이 열리면 있다.
    trails;
    // 앞선 판이 세워 바뀔 수 있는 담. 그림자도 가림막에 새기지 않고 프레임마다 얹는다.
    unsettled = [];
    // 그림의 점 하나가 차지하는 화면의 점
    zoom = 1;
    // 좌우로 골목 밖을 이만큼(칸) 더 보인다. 구석에 겹친 지도, 글자, 버튼이 가장자리를 달리는 나를 가리지 않게 한다.
    beside = 0;
    eye = { x: 0, y: 0 };
    // 지금 가운데에 두는 쪽(판의 차례)
    watched = 0;
    // 판을 가린 단계(실수). 0이면 다 열렸고 COVER_STEPS면 다 가렸다.
    cover = 0;
    // 화면의 가운데가 나보다 앞선 만큼(칸)
    lead = { x: 0, y: 0 };
    leadSpeed = { x: 0, y: 0 };
    constructor(canvas, map, jump, sprites) {
        this.screen = canvas.getContext("2d");
        this.map = map.getContext("2d");
        this.jump = jump;
        this.sprites = sprites;
        this.blockShade.fillStyle = SHADOW;
        for (let z = 0; z <= WALL_EAVES; z++)
            this.blockShade.fillRect(Math.round(z * SUN.x), Math.round(z * SUN.y), CELL, CELL);
        this.airShade.fillStyle = OUTLINE;
        for (let y = 0; y < AIR_SHADE.height; y++) {
            const half = Math.round((AIR_SHADE.width / 2) * Math.sqrt(1 - ((y + 0.5) / (AIR_SHADE.height / 2) - 1) ** 2));
            this.airShade.fillRect(AIR_SHADE.width / 2 - half, y, half * 2, 1);
        }
        this.ground.translate(OUTSIDE_CELLS * CELL, OUTSIDE_CELLS * CELL);
        this.pave();
        this.fit();
    }
    // 캔버스는 크기를 바꾸면 지워진다. 빈 화면이 나가지 않게 그리기 바로 앞에서만 부른다.
    fit() {
        const { canvas } = this.screen;
        const width = Math.round(canvas.clientWidth * devicePixelRatio);
        const height = Math.round(canvas.clientHeight * devicePixelRatio);
        if (canvas.width === width && canvas.height === height)
            return;
        canvas.width = width;
        canvas.height = height;
        this.zoom = Math.max(1, Math.round(Math.min(width, height) / (VIEW_CELLS * CELL)));
        this.widen();
    }
    // 왼쪽 끝은 지도가, 오른쪽 끝은 버튼이 덮는다. 넓은 쪽에 맞추고, 감춘 버튼은 치지 않는다.
    widen() {
        const button = this.jump.hidden ? 0 : this.screen.canvas.clientWidth - this.jump.getBoundingClientRect().left;
        const widest = Math.max(this.map.canvas.getBoundingClientRect().right, button);
        this.beside = Math.min((widest * devicePixelRatio) / this.zoom / CELL + 1, OUTSIDE_CELLS);
    }
    pave() {
        const g = this.ground;
        const outside = this.sprites.named("outside");
        for (let y = -OUTSIDE_CELLS; y < GRID_CELLS + OUTSIDE_CELLS; y++) {
            for (let x = -OUTSIDE_CELLS; x < GRID_CELLS + OUTSIDE_CELLS; x++)
                this.sprites.draw(g, outside, x * CELL, y * CELL);
        }
        const stones = this.sprites.named("ground");
        for (let y = 0; y < ALLEY; y += stones.h)
            for (let x = 0; x < ALLEY; x += stones.w)
                this.sprites.draw(g, stones, x, y);
        for (let x = 0, i = 0; x < ALLEY; i++) {
            const house = this.sprites.named(HOUSES[i % HOUSES.length]);
            this.sprites.draw(g, house, x, 0);
            x += house.w;
        }
    }
    open(round, me) {
        this.cells = [];
        this.crosses = [];
        this.unsettled = [];
        this.trails = new Trails(round, me.id);
        this.shade.clearRect(0, 0, ALLEY, ALLEY);
        this.shade.fillStyle = SHADOW;
        this.shade.fillRect(0, 0, ALLEY, HOUSE_SHADOW);
        for (let i = 0; i < GRID_CELLS; i++) {
            this.block({ x: -1, y: i }, "edge-left");
            this.block({ x: GRID_CELLS, y: i }, "edge-right");
            this.block({ x: i, y: GRID_CELLS }, "edge-bottom");
        }
        this.block({ x: -1, y: -1 }, "edge-top-left");
        this.block({ x: GRID_CELLS, y: -1 }, "edge-top-right");
        this.block({ x: -1, y: GRID_CELLS }, "edge-bottom-left");
        this.block({ x: GRID_CELLS, y: GRID_CELLS }, "edge-bottom-right");
        for (const thing of round.things) {
            // 마을 물건의 그림이 아직 없어 바위로 그린다.
            const name = thing.kind === "tree" ? "tree-1" : "rock-1";
            this.cells[indexOf(thing)] = this.sprites.named(name);
            this.sprites.drawShadow(this.shade, name, (thing.x + 0.5) * CELL, (thing.y + 1) * CELL);
        }
        // 감췄던 버튼이 다시 보이는 때다. 창의 크기가 그대로면 fit이 다시 재지 않는다.
        this.widen();
        this.watched = me.id;
        this.cover = 0;
        this.lead = this.wantedLead(me);
        this.leadSpeed = { x: 0, y: 0 };
    }
    // 굳은 판이 한 걸음 갈 때마다 부른다.
    settle(round) {
        this.lowerUnsettled();
        this.trails.settle(round);
        const { steps, paths } = this.trails;
        for (const r of round.runners) {
            const path = paths[r.id];
            if (!fallen(r))
                this.settleWall(path, path.length - 3 - WALL_RISES_AFTER_CELLS, path.length, lookOf(r.id).wall);
            else if (path.length === steps) {
                // 이번 걸음에 탈락했다.
                for (let i = 0; i < path.length; i++)
                    this.settleWall(path, i, path.length, "faded");
                this.crosses.push(path[path.length - 1]);
            }
        }
    }
    // 앞선 판의 길을 다시 잇는다. foresee는 굳은 판 뒤의 걸음마다 그 걸음을 간 판을 넘긴다.
    foresee(firm, at, jumped, foresee) {
        this.lowerUnsettled();
        this.trails.forget();
        foresee((round) => this.trails.extend(round));
        this.trails.correct(at, jumped);
        for (const r of firm.runners) {
            if (fallen(r))
                continue;
            const path = this.trails.paths[r.id];
            const standing = path.length - 1 - WALL_RISES_AFTER_CELLS;
            for (let i = Math.max(this.trails.steps - 1 - WALL_RISES_AFTER_CELLS, 0); i < standing; i++) {
                if (this.wall(path, i, standing, lookOf(r.id).wall))
                    this.unsettled.push(path[i]);
            }
        }
    }
    lowerUnsettled() {
        for (const cell of this.unsettled)
            this.cells[indexOf(cell)] = undefined;
        this.unsettled = [];
    }
    settleWall(path, i, standing, color) {
        if (this.wall(path, i, standing, color))
            this.castBlock(this.shade, path[i]);
    }
    // 길의 i번째 칸에 담을 세운다. 조각은 앞에서부터 standing칸까지 선 담 가운데 이어지는 쪽으로 고른다.
    wall(path, i, standing, color) {
        const cell = path[i];
        if (!cell || cell.air)
            return false;
        let links = 0;
        for (const j of [i - 1, i + 1]) {
            const near = path[j];
            if (!near || near.air || j >= standing)
                continue;
            links += near.y < cell.y ? 1 : near.x > cell.x ? 2 : near.y > cell.y ? 4 : 8;
        }
        this.cells[indexOf(cell)] = this.sprites.named(`wall-${color}-${links}`);
        return true;
    }
    // 칸을 꽉 채우고 선 것
    block(cell, name) {
        this.cells[indexOf(cell)] = this.sprites.named(name);
        this.castBlock(this.shade, cell);
    }
    castBlock(g, { x, y }) {
        g.drawImage(this.blockShade.canvas, x * CELL, y * CELL);
    }
    draw({ ahead, firm, me, target, at }, seconds) {
        this.fit();
        this.turnTo(target, seconds);
        const watched = ahead.runners[this.watched];
        const out = fallen(firm.runners[me]);
        this.moveLead(out ? NO_LEAD : this.wantedLead(watched), seconds);
        const spot = this.middle(watched.id, at);
        this.follow(spot);
        // 탈락한 자리의 고리는 X처럼 담의 지붕에 맞춘다.
        if (out)
            spot.up = 1;
        const s = this.screen;
        const { width, height } = s.canvas;
        const corner = this.toScreen({ x: 0, y: 0 });
        const running = ahead.runners.filter((r) => !fallen(firm.runners[r.id]));
        s.imageSmoothingEnabled = false;
        s.clearRect(0, 0, width, height);
        s.setTransform(this.zoom, 0, 0, this.zoom, corner.x, corner.y);
        s.drawImage(this.ground.canvas, -OUTSIDE_CELLS * CELL, -OUTSIDE_CELLS * CELL);
        this.castShade(running, at, corner);
        // 같은 줄에서도 아래에 있는 쪽이 앞이다.
        const standing = running.map((r) => ({ r, ...this.rowsOf(r, at), y: this.trails.place(r.id, at).y })).sort((a, b) => a.y - b.y);
        const { from, to } = this.trails.leg(watched.id, Math.floor(at));
        // 고리는 내 발밑에만 있다.
        const ringRow = watched.id === me ? from.y : Infinity;
        const cell = CELL * this.zoom;
        const left = Math.max(Math.floor(-corner.x / cell), -1);
        const right = Math.min(Math.floor((width - corner.x) / cell), GRID_CELLS);
        // 위로 뛰는 쪽의 머리가 화면에 걸치는 네 줄 아래까지 그린다.
        const last = Math.min(Math.floor((height - corner.y) / cell) + 4, GRID_CELLS);
        for (let y = Math.max(Math.floor(-corner.y / cell), -1); y <= last; y++) {
            for (let x = left; x <= right; x++) {
                const sprite = this.cells[indexOf({ x, y })];
                if (sprite)
                    this.sprites.draw(s, sprite, (x + 0.5) * CELL, (y + 1) * CELL);
            }
            for (const cross of this.crosses)
                if (cross.y === y)
                    this.cross(cross);
            for (const { r, shade } of standing)
                if (shade === y)
                    this.shadeUnder(r, at);
            if (y === ringRow)
                this.ring(spot);
            else if (y > ringRow && y <= Math.max(from.y, to.y) + 1)
                this.ringOver(spot, watched, at, y);
            for (const { r, body } of standing) {
                if (body === y)
                    this.runner(r, at);
                else if (body === y - 1)
                    this.leaveWall(r, at, y);
            }
        }
        s.resetTransform();
        if (at < 1)
            this.arrow(watched);
        if (this.cover > 0) {
            s.globalAlpha = Math.ceil(this.cover) / COVER_STEPS;
            s.fillStyle = NIGHT;
            s.fillRect(0, 0, width, height);
            s.globalAlpha = 1;
        }
        this.drawMap(running, watched, at);
    }
    // 다 가린 프레임에 옮긴다. 먼 거리를 훑는 것도, 앞서던 만큼이 한 번에 풀리는 것도 보이지 않는다.
    turnTo(target, seconds) {
        const steps = seconds / COVER_STEP_SECONDS;
        if (this.watched === target) {
            this.cover = Math.max(this.cover - steps, 0);
            return;
        }
        this.cover = Math.min(this.cover + steps, COVER_STEPS);
        if (this.cover < COVER_STEPS)
            return;
        this.watched = target;
        this.lead = { x: 0, y: 0 };
        this.leadSpeed = { x: 0, y: 0 };
    }
    castShade(running, at, corner) {
        const s = this.screen;
        const g = this.shadeNow;
        const { width, height } = s.canvas;
        if (g.canvas.width !== width || g.canvas.height !== height) {
            g.canvas.width = width;
            g.canvas.height = height;
            g.imageSmoothingEnabled = false;
        }
        g.clearRect(0, 0, width, height);
        g.setTransform(this.zoom, 0, 0, this.zoom, corner.x, corner.y);
        g.drawImage(this.shade.canvas, 0, 0);
        for (const cell of this.unsettled)
            this.castBlock(g, cell);
        for (const r of running) {
            const spot = this.middle(r.id, at);
            const { x, y } = this.toScreen(spot);
            const { name, flipped } = this.pose(r, at);
            g.setTransform(this.zoom, 0, 0, this.zoom, x, y);
            g.globalAlpha = 1 - spot.up;
            this.sprites.drawShadow(g, name, 0, CELL / 2 + DROP, flipped);
            if (spot.up === 0)
                continue;
            // 떠 있는 쪽의 그림자는 담 위까지 따로 그린다. 바닥이 두 번 짙어지지 않게 그 자리를 비운다.
            g.globalAlpha = spot.up;
            g.globalCompositeOperation = "destination-out";
            this.drawAirShade(g, spot.up);
            g.globalCompositeOperation = "source-over";
        }
        g.globalAlpha = 1;
        g.resetTransform();
        s.save();
        s.resetTransform();
        s.globalCompositeOperation = "multiply";
        s.drawImage(g.canvas, 0, 0);
        s.restore();
    }
    // 멈춰 있거나 떠 있으면 첫 장이다.
    pose(r, at) {
        const { from, to } = this.trails.leg(r.id, Math.floor(at));
        return this.sprites.running(r.id, r.dir, from === to || from.air || to.air ? 0 : at - 1);
    }
    // 두 줄에 걸치면 아래 줄에 그린다. 그래서 위로 달려도 떠나는 칸에 방금 선 제 담보다 앞이고, 떠 있는 쪽의 그림자가 담 위에 진다.
    // 아래로 뛰어오르는 몸만 반을 건너 발이 앞 칸의 담과 나무보다 높아질 때까지 떠나는 줄에 둔다.
    rowsOf(r, at) {
        const step = Math.floor(at);
        const { from, to } = this.trails.leg(r.id, step);
        const shade = Math.max(from.y, to.y);
        const leaping = !from.air && to.air && at - step < 0.5;
        return { body: leaping ? from.y : shade, shade };
    }
    middle(id, at) {
        const { x, y, up } = this.trails.place(id, at);
        return { x: x + 0.5, y: y + 0.5, up };
    }
    // 앞이 덜 보이는 짧은 쪽으로 달릴 때만 앞선다. 긴 쪽은 앞서지 않아도 앞이 넉넉하다.
    wantedLead(me) {
        const { width, height } = this.screen.canvas;
        const alongShortSide = (me.dir % 2 === 0) === width > height;
        return ahead({ x: 0, y: 0 }, me.dir, alongShortSide ? VIEW_LEAD_CELLS : 0);
    }
    // 따라가는 쪽의 자리는 늦지 않게 따라간다. 늦으면 꺾을 때마다 화면이 쏠린다.
    follow(watched) {
        const { width, height } = this.screen.canvas;
        this.eye.x = this.kept(watched.x + this.lead.x, width, this.beside, this.beside);
        this.eye.y = this.kept(watched.y + this.lead.y, height, SEEN_ABOVE_CELLS, SEEN_BELOW_CELLS);
    }
    // 골목 밖이 앞쪽으로 before칸, 뒤쪽으로 after칸 넘게 보이지 않게 멈춘다. 그보다 화면이 크면 가운데에 둔다.
    kept(center, length, before, after) {
        const half = length / this.zoom / CELL / 2;
        const nearest = half - before;
        const farthest = GRID_CELLS + after - half;
        return nearest >= farthest ? (nearest + farthest) / 2 : Math.min(Math.max(center, nearest), farthest);
    }
    // 출렁이지 않는 용수철로 옮긴다. 꺾어도 화면이 갑자기 밀리지 않는다.
    moveLead(target, seconds) {
        const pull = 2 / Math.max(VIEW_LEAD_SECONDS, 0.001);
        const fade = Math.exp(-pull * seconds);
        for (const axis of ["x", "y"]) {
            const gap = this.lead[axis] - target[axis];
            const change = (this.leadSpeed[axis] + pull * gap) * seconds;
            this.leadSpeed[axis] = (this.leadSpeed[axis] - pull * change) * fade;
            this.lead[axis] = target[axis] + (gap + change) * fade;
        }
    }
    toScreen(spot) {
        const { width, height } = this.screen.canvas;
        const at = (cell, eye, length) => Math.round(length / 2 + (cell - eye) * CELL * this.zoom);
        return { x: at(spot.x, this.eye.x, width), y: at(spot.y, this.eye.y, height) };
    }
    // spot을 (0, 0)으로 두고 그림의 점 단위로 그리게 한다.
    around(spot, paint) {
        const { x, y } = this.toScreen(spot);
        this.screen.save();
        this.screen.setTransform(this.zoom, 0, 0, this.zoom, x, y);
        paint(this.screen);
        this.screen.restore();
    }
    ring(spot) {
        this.around(spot, (s) => this.sprites.draw(s, this.sprites.named("ring"), 0, footBelow(spot.up)));
    }
    // row줄에 선 것이 덮은 고리의 앞쪽을 다시 그린다. 고리가 나를 알아보는 표시라 늘 보여야 한다.
    // 뒤쪽은 몸이 떠올라 비킨 만큼, 그리고 그 줄로 내려간 만큼 드러낸다.
    ringOver(spot, me, at, row) {
        const s = this.screen;
        const step = Math.floor(at);
        const { from, to } = this.trails.leg(me.id, step);
        const entered = to.y === row && from.y < row ? at - step : 0;
        s.beginPath();
        this.outlineFront(me, at, row);
        this.around(spot, () => {
            const center = footBelow(spot.up);
            s.rect(-CELL, center - RING_BACK * Math.min(Math.max(spot.up, entered) * 2, 1), CELL * 2, CELL);
            s.clip();
            this.sprites.draw(s, this.sprites.named("ring"), 0, center);
        });
    }
    runner(r, at) {
        const { name, flipped } = this.pose(r, at);
        const spot = this.middle(r.id, at);
        this.around(spot, (s) => {
            s.translate(0, bodyBelow(spot.up));
            if (flipped)
                s.scale(-1, 1);
            this.sprites.draw(s, this.sprites.named(name), 0, 0);
        });
    }
    leaveWall(r, at, row) {
        const s = this.screen;
        s.beginPath();
        if (!this.outlineFront(r, at, row))
            return;
        s.save();
        s.clip();
        this.runner(r, at);
        s.restore();
    }
    // 위로 온 쪽은 방금 떠난 row줄의 담보다 앞이다. 곧장 가면 발이 그 지붕을 벗어날 때까지 앞에 두고, 꺾으면 간 만큼씩 담 뒤로 넣는다.
    // 앞에 둘 곳을 지금의 길(path)에 더하고, 있으면 참을 돌려준다.
    outlineFront(r, at, row) {
        const step = Math.floor(at);
        const { from, to } = this.trails.leg(r.id, step);
        const before = this.trails.leg(r.id, step - 1).from;
        if (before.y !== row || from.y !== row - 1)
            return false;
        const { x, y, up } = this.middle(r.id, at);
        const roof = row * CELL - THING_OVERLAP;
        const front = Math.round(y * CELL + bodyBelow(up) - (to.y === from.y ? (at - step) * CELL : 0));
        if (front <= roof)
            return false;
        this.screen.rect((x - 1) * CELL, roof, CELL * 2, front - roof);
        return true;
    }
    // 떠 있는 쪽의 바로 밑에 그림자를 놓는다.
    shadeUnder(r, at) {
        const spot = this.middle(r.id, at);
        if (spot.up === 0)
            return;
        this.around(spot, (s) => {
            s.globalAlpha = AIR_SHADE.dark * spot.up;
            this.drawAirShade(s, spot.up);
        });
    }
    // 원점은 칸의 가운데다.
    drawAirShade(g, up) {
        g.drawImage(this.airShade.canvas, -AIR_SHADE.width / 2, footBelow(up) - AIR_SHADE.height / 2);
    }
    // 담의 지붕에 맞춰 올려 그린다. 그래야 아래 칸의 담이 가리지 않는다.
    cross(cell) {
        this.around(cell, (s) => {
            s.translate(0, -WALL_OVERLAP);
            s.scale(MARK, MARK);
            s.fillStyle = OUTLINE;
            for (let i = 0; i < 4; i++) {
                s.fillRect(i * 2, i * 2, 2, 2);
                s.fillRect(6 - i * 2, i * 2, 2, 2);
            }
        });
    }
    arrow(me) {
        this.around(this.middle(me.id, 0), (s) => {
            s.translate(0, DROP);
            s.scale(MARK, MARK);
            s.rotate((me.dir * Math.PI) / 2);
            s.fillStyle = CREAM;
            for (let i = 0; i < 4; i++)
                s.fillRect(i - 4, -12 - i, 8 - i * 2, 1);
        });
    }
    drawMap(running, watched, at) {
        const m = this.map;
        const { width } = m.canvas;
        m.fillStyle = MAP_GROUND;
        m.fillRect(0, 0, width, width);
        if (MAP_SHOWS_WALLS) {
            m.scale(width / ALLEY, width / ALLEY);
            m.drawImage(this.ground.canvas, -OUTSIDE_CELLS * CELL, -OUTSIDE_CELLS * CELL);
            this.cells.forEach((sprite, i) => this.sprites.draw(m, sprite, ((i % ROW) - 0.5) * CELL, Math.floor(i / ROW) * CELL));
            m.resetTransform();
        }
        // 따라가는 쪽이 맨 위에 보이게 마지막에 그린다.
        for (const r of [...running].sort((a, b) => Number(a === watched) - Number(b === watched))) {
            const size = r === watched ? 38 : 22;
            const { x, y } = this.middle(r.id, at);
            const edge = (cell) => Math.min(Math.max((cell / GRID_CELLS) * width - size / 2, 0), width - size);
            m.fillStyle = lookOf(r.id).color;
            m.fillRect(edge(x), edge(y), size, size);
        }
    }
}
