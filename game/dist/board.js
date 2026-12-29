// 골목과 지도를 그린다. 바닥과 그림자를 깐 뒤 맵의 위 줄부터 아래 줄로 그려, 아래 줄에 선 것이 위 줄을 가린다.
import { Effects, shaken, stillUp } from "./effects.js";
import { ahead, Round } from "./round.js";
import { calm } from "./hud.js";
import { boardScale } from "./layout.js";
import { decorDrawn, thingsDrawn } from "./scenery.js";
import { CELL, layer, lookOf, SHADOW, SUN } from "./sprites.js";
import { fallen, Trails } from "./trails.js";
import { CELLS_PER_SECOND, COVER_STEP_SECONDS, COVER_STEPS, GRID_CELLS, MAP_GROUND, NIGHT, VIEW_LEAD_CELLS, VIEW_LEAD_SECONDS, WALL_RISES_AFTER_CELLS, } from "./tuning.js";
// 골목 밖에 그리는 숲의 두께(칸). 돌길 한 장의 크기와 같아, 맵과 숲을 한 격자로 깐다.
const OUTSIDE_CELLS = 8;
const TILE = OUTSIDE_CELLS * CELL;
const ALLEY = GRID_CELLS * CELL;
const ALLEY_TILES = ALLEY / TILE;
// 맵의 벽까지 한 겹 두른 한 줄
const ROW = GRID_CELLS + 2;
// 위쪽 끝에서는 집이 다 보이고 아래쪽 끝에서는 울타리의 윗부분이 보인다(칸).
const SEEN_ABOVE_CELLS = 4;
const SEEN_BELOW_CELLS = 0.5;
const HOUSES = ["house-ivy", "house-florist", "house-florist", "house-ivy"];
const HOUSE_SHADOW = 17;
// 빈 골목의 지형지물을 고르는 씨앗
const EMPTY_SEED = 73;
// 땅에서는 이만큼 내려 그려, 바로 아래 칸의 담이 다리를 가려 그 뒤로 달리는 것으로 보이게 한다.
const DROP = 5;
// 담 하나의 그림(높이 32)보다 발이 높이 떠야 담 위를 걷는 것으로 보이지 않는다.
const LIFT = 30;
const WALL_EAVES = 9;
// 담이 위 칸을 덮는 높이와, 발이 칸의 아래 끝에서 떨어진 만큼
const WALL_OVERLAP = 8;
const FOOT = 3;
// 탈락한 쪽을 칸의 아래 끝에서 올려 그리는 만큼. 담의 지붕에 맞춰, 바로 아래 칸의 담이 가리지 않는다.
const OUT_LIFT = 6;
// 나무와 바위가 위 칸을 덮는 높이
const THING_OVERLAP = 12;
// 바로 아래 칸에 선 것의 뒤에서 피어오르게 먼지를 올리는 만큼
const DUST_LIFT = 10;
// 고리의 가운데에서 뒤쪽 끝까지
const RING_BACK = 9;
// 떠 있는 쪽의 바로 밑에 지는 그림자
const AIR_SHADE = { width: 22, height: 8, dark: 0.5 };
// 칸의 가운데에서 화살표의 가운데까지(칸)
const ARROW_AHEAD_CELLS = 1.5;
const OUTLINE = "#2b1d18";
// 지도의 네모(u). 따라가는 쪽이 크다(DESIGN.md의 "Map square").
const DOT = { watched: 7, other: 4 };
const NO_LEAD = { x: 0, y: 0 };
// 칸의 가운데에서 그림의 기준점까지, 그리고 고리와 떠 있는 쪽의 그림자가 놓이는 발밑까지
const bodyBelow = (up) => CELL / 2 + DROP * (1 - up) - LIFT * up;
const footBelow = (up) => CELL / 2 - FOOT + DROP * (1 - up) - WALL_OVERLAP * up;
const indexOf = (cell) => (cell.y + 1) * ROW + cell.x + 1;
export class Board {
    screen;
    hud;
    sprites;
    // 지형 그림을 받은 뒤에 만든다.
    outside;
    // 칸을 꽉 채우고 선 것의 그림자
    blockShade;
    airShade;
    decor = [];
    // 칸에 선 것의 그림자를 한 색으로 모은 가림막. 화면보다 한 칸 넓어, 칸이 바뀌거나 화면이 한 칸을 넘어갈 때만 다시 그린다.
    shade = layer();
    // 가림막의 왼쪽 위에 있는 칸. 다시 그려야 하면 null
    shadeFrom = null;
    // 가림막에 달리는 쪽의 그림자까지 더한 이번 프레임의 것. 겹쳐도 짙어지지 않게 바닥에 한 번만 곱한다.
    shadeNow = layer();
    // 칸마다 서 있는 담, 나무, 바위, 맵의 벽
    cells = [];
    // 나무와 바위의 그림자. 여기에 없는 것은 blockShade가 진다.
    thingShades = new Map();
    // 먼지를 가리지 못하는 낮은 것
    rocks = new Set();
    // 판이 열리면 있다.
    trails;
    effects;
    // 앞선 판이 세워 바뀔 수 있는 담
    unsettled = [];
    // 배치하는 단위 하나가 차지하는 화면의 픽셀
    zoom = 0;
    // 마지막으로 맞춘 DPR. 브라우저를 확대하면 창의 픽셀 수는 그대로이고 이것만 바뀐다.
    ratio = 0;
    // 좌우로 골목 밖을 이만큼(칸) 더 보인다. 구석에 겹친 지도, 글자, 버튼이 가장자리를 달리는 나를 가리지 않게 한다.
    beside = 0;
    eye = { x: 0, y: 0 };
    // 지금 가운데에 두는 쪽(판의 차례). 받은 판을 아직 그리지 않았으면 -1
    watched = 0;
    // 판을 가린 단계(실수). 0이면 다 열렸고 COVER_STEPS면 다 가렸다.
    cover = 0;
    // 결과에서 비출 쪽을 비추고 있다. 맵의 끝에서 멈추지 않는다.
    staged = false;
    // 1등 동작을 시작한 때(초)와 이번 프레임의 장. 시작하기 전에는 null
    wonAt = null;
    won = null;
    // 화면의 가운데가 나보다 앞선 만큼(칸). below는 구경의 안내 때문에 맵의 아래를 더 보이는 만큼이다.
    lead = { x: 0, y: 0, below: 0 };
    leadSpeed = { x: 0, y: 0, below: 0 };
    constructor(canvas, hud, sprites) {
        this.screen = canvas.getContext("2d");
        this.hud = hud;
        this.sprites = sprites;
        const eaves = { x: Math.ceil(WALL_EAVES * SUN.x), y: Math.ceil(WALL_EAVES * SUN.y) };
        this.blockShade = sprites.make(CELL + eaves.x, CELL + eaves.y, CELL / 2, CELL, (g, dots) => {
            g.fillStyle = SHADOW;
            for (let z = 0; z <= WALL_EAVES * dots; z++)
                g.fillRect(Math.round(z * SUN.x), Math.round(z * SUN.y), CELL * dots, CELL * dots);
        });
        this.airShade = sprites.make(AIR_SHADE.width, AIR_SHADE.height, AIR_SHADE.width / 2, AIR_SHADE.height / 2, (g, dots) => {
            const across = (AIR_SHADE.width / 2) * dots;
            const down = (AIR_SHADE.height / 2) * dots;
            g.fillStyle = OUTLINE;
            for (let y = 0; y < down * 2; y++) {
                const half = Math.round(across * Math.sqrt(1 - ((y + 0.5) / down - 1) ** 2));
                g.fillRect(across - half, y, half * 2, 1);
            }
        });
        this.fit();
    }
    // 창에 맞췄으면 참이다. 캔버스는 크기를 바꾸면 지워진다. 판이 보이는 동안에는 그리기 바로 앞에서만 부른다.
    fit() {
        const { canvas } = this.screen;
        const width = Math.round(canvas.clientWidth * devicePixelRatio);
        const height = Math.round(canvas.clientHeight * devicePixelRatio);
        if (this.ratio === devicePixelRatio && canvas.width === width && canvas.height === height)
            return false;
        this.ratio = devicePixelRatio;
        canvas.width = width;
        canvas.height = height;
        this.zoom = boardScale(width, height);
        this.sprites.fit(this.zoom);
        this.hud.fit(width, height);
        this.shadeNow.canvas.width = width;
        this.shadeNow.canvas.height = height;
        this.shadeNow.imageSmoothingEnabled = false;
        this.shade.canvas.width = width + CELL * this.zoom;
        this.shade.canvas.height = height + CELL * this.zoom;
        this.shade.imageSmoothingEnabled = false;
        this.shadeFrom = null;
        this.widen();
        return true;
    }
    // 왼쪽 끝은 지도가, 오른쪽 끝은 버튼이 덮는다.
    widen() {
        this.beside = Math.min(this.hud.column / this.zoom / CELL + 1, OUTSIDE_CELLS);
    }
    // 바닥, 골목 밖의 숲, 꾸밈, 집을 보이는 만큼만 깐다.
    pave(corner) {
        const s = this.screen;
        const { width, height } = s.canvas;
        const tile = TILE * this.zoom;
        const stones = this.sprites.named("ground");
        const right = Math.floor((width - corner.x) / tile);
        const bottom = Math.floor((height - corner.y) / tile);
        for (let y = Math.floor(-corner.y / tile); y <= bottom; y++) {
            for (let x = Math.floor(-corner.x / tile); x <= right; x++) {
                const inside = x >= 0 && y >= 0 && x < ALLEY_TILES && y < ALLEY_TILES;
                this.sprites.draw(s, inside ? stones : this.outside, x * TILE, y * TILE);
            }
        }
        const cell = CELL * this.zoom;
        for (const { sprite, x, y } of this.decor) {
            const seen = (x + 1) * cell > -corner.x && x * cell < width - corner.x && (y + 1) * cell > -corner.y && y * cell < height - corner.y;
            if (seen)
                this.sprites.draw(s, sprite, x * CELL, y * CELL);
        }
        if (corner.y <= 0)
            return;
        for (let x = 0, i = 0; x < ALLEY; i++) {
            const house = this.sprites.named(HOUSES[i % HOUSES.length]);
            this.sprites.draw(s, house, x, 0);
            x += house.w;
        }
    }
    // 지켜보는 판이면 me가 null이다.
    open(round, me) {
        this.furnish(round.things);
        this.trails = new Trails(round, me && me.id);
        this.effects = new Effects(this.trails);
        // 감췄던 버튼이 다시 보이는 때다. 창의 크기가 그대로면 fit이 다시 재지 않는다.
        this.widen();
        this.watched = me ? me.id : -1;
        this.cover = 0;
        this.staged = false;
        this.wonAt = null;
        this.won = null;
        this.lead = { ...(me ? this.wantedLead(me) : NO_LEAD), below: 0 };
        this.leadSpeed = { x: 0, y: 0, below: 0 };
    }
    // 사람 없는 골목의 위쪽 끝. 방에 없는 동안 여는 화면의 뒤에 보인다. 창에 맞춘 뒤에 부른다.
    drawEmpty() {
        this.furnish(new Round(EMPTY_SEED, []).things);
        this.eye = { x: GRID_CELLS / 2, y: this.kept(0, this.screen.canvas.height, SEEN_ABOVE_CELLS, SEEN_BELOW_CELLS) };
        const seen = this.lay([], 0);
        for (let y = seen.top; y <= seen.bottom; y++)
            this.drawRow(y, seen);
        this.screen.resetTransform();
    }
    // 맵의 벽, 지형지물, 꾸밈만 있는 골목을 만든다.
    furnish(things) {
        this.outside ??= this.sprites.tiled("outside", OUTSIDE_CELLS);
        this.cells = [];
        this.unsettled = [];
        this.shadeFrom = null;
        for (let i = 0; i < GRID_CELLS; i++) {
            this.block({ x: -1, y: i }, "edge-left");
            this.block({ x: GRID_CELLS, y: i }, "edge-right");
            this.block({ x: i, y: GRID_CELLS }, "edge-bottom");
        }
        this.block({ x: -1, y: -1 }, "edge-top-left");
        this.block({ x: GRID_CELLS, y: -1 }, "edge-top-right");
        this.block({ x: -1, y: GRID_CELLS }, "edge-bottom-left");
        this.block({ x: GRID_CELLS, y: GRID_CELLS }, "edge-bottom-right");
        for (const thing of thingsDrawn(things)) {
            this.block(thing, thing.name);
            this.thingShades.set(this.sprites.named(thing.name), this.sprites.shadow(thing.name));
            if (thing.kind === "rock")
                this.rocks.add(this.sprites.named(thing.name));
        }
        this.decor = decorDrawn(things).map(({ x, y, name }) => ({ sprite: this.sprites.named(name), x, y }));
    }
    // 굳은 판이 한 걸음 갈 때마다 부른다. gone은 나간 사람의 자리 번호다.
    settle(round, gone) {
        this.lowerUnsettled();
        this.trails.settle(round);
        this.effects.settle(round, gone);
        const { steps, paths } = this.trails;
        for (const r of round.runners) {
            const path = paths[r.id];
            if (!fallen(r))
                this.wall(path, path.length - 3 - WALL_RISES_AFTER_CELLS, path.length, lookOf(r.look).wall);
            else if (path.length === steps) {
                // 이번 걸음에 탈락했다.
                for (let i = 0; i < path.length; i++)
                    this.wall(path, i, path.length, "faded");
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
                if (this.wall(path, i, standing, lookOf(r.look).wall))
                    this.unsettled.push(path[i]);
            }
        }
    }
    // 그리는 프레임마다 부른다. at은 화면의 걸음, now는 초고, fresh가 거짓이면 가렸다 돌아온 화면이다.
    look(at, now, fresh) {
        this.effects.look(at, now, fresh, (cell) => {
            const sprite = this.cells[indexOf(cell)];
            return sprite !== undefined && !this.rocks.has(sprite);
        });
    }
    // 부딪힘의 효과가 아직 보인다.
    crashing(now) {
        return this.effects.outs.some((out) => out.crashed && this.sprites.effect("crash", now - out.since));
    }
    lowerUnsettled() {
        for (const cell of this.unsettled)
            this.cells[indexOf(cell)] = undefined;
        this.unsettled = [];
        this.shadeFrom = null;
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
    block(cell, name) {
        this.cells[indexOf(cell)] = this.sprites.named(name);
    }
    draw({ ahead, firm, me, target, phase, explained, at, now }, seconds) {
        const fitted = this.fit();
        const turned = this.turnTo(target, seconds);
        const over = phase === "over";
        const watched = ahead.runners[this.watched];
        const spot = this.middle(watched.id, at);
        const mine = me === null ? null : firm.runners[me];
        const steers = mine !== null && !fallen(mine);
        if (over && this.watched === target)
            this.stage(firm.runners[target], mine !== null, firm.runners.length, spot, fitted || turned, seconds);
        else {
            const below = this.hud.bandBelow(phase, explained) / this.zoom / CELL;
            if (fitted || turned)
                Object.assign(this.lead, { below });
            this.moveLead({ ...(steers ? this.wantedLead(watched) : NO_LEAD), below }, seconds);
        }
        this.follow(spot);
        if (mine && !calm.matches)
            this.shake(mine, now);
        const s = this.screen;
        const { width, height } = s.canvas;
        const running = ahead.runners.filter((r) => !fallen(firm.runners[r.id]));
        if (over)
            for (const { id, look } of running)
                if (this.trails.rests(id, at)) {
                    this.wonAt ??= now;
                    this.won = this.sprites.timed(look, "win", calm.matches ? Infinity : now - this.wonAt);
                }
        const seen = this.lay(running, at);
        // 같은 줄에서도 아래에 있는 쪽이 앞이다.
        const standing = running.map((r) => ({ r, ...this.rowsOf(r, at), y: this.trails.place(r.id, at).y })).sort((a, b) => a.y - b.y);
        const { from, to } = this.trails.leg(watched.id, Math.floor(at));
        // 고리는 달리는 내 발밑에만 있다.
        const ringRow = steers && !over ? from.y : Infinity;
        for (let y = seen.top; y <= seen.bottom; y++) {
            this.drawRow(y, seen);
            for (const { r, crashed, since } of this.effects.outs)
                if (crashed && r.y === y - 1)
                    this.effect("crash", now - since, r, 0);
            for (const out of this.effects.outs)
                if (out.r.y === y)
                    this.fallenRunner(out, at, now);
            for (const { r, shade } of standing)
                if (shade === y)
                    this.shadeUnder(r, at);
            if (y === ringRow) {
                this.ring(spot);
                if (at < 1)
                    this.arrow(watched, at);
            }
            else if (y > ringRow && y <= Math.max(from.y, to.y) + 1)
                this.ringOver(spot, watched, at, y);
            for (const { r, body } of standing) {
                if (body === y)
                    this.runner(r, at);
                else if (body === y - 1)
                    this.leaveWall(r, at, y);
            }
            for (const dust of this.effects.dusts) {
                if (dust.there && dust.y === y)
                    this.effect(dust.move, (at - dust.since) / CELLS_PER_SECOND, dust, dust.raised ? DUST_LIFT : 0);
            }
        }
        s.resetTransform();
        // 결과의 연승은 판이 끝난 뒤의 수다. 그때 서 있는 쪽은 1등뿐이다.
        for (const r of running)
            if (r.seat !== null)
                this.streak(r, r.streak + Number(over), at);
        if (this.cover > 0) {
            s.globalAlpha = Math.ceil(this.cover) / COVER_STEPS;
            s.fillStyle = NIGHT;
            s.fillRect(0, 0, width, height);
            s.globalAlpha = 1;
        }
        this.drawMap(running, watched, at);
    }
    // 바닥과 그림자를 깔고, 그릴 칸의 범위를 돌려준다. 배율과 자리는 맵에 맞춰 둔 채다.
    lay(running, at) {
        const s = this.screen;
        const { width, height } = s.canvas;
        const corner = this.toScreen({ x: 0, y: 0 });
        s.imageSmoothingEnabled = false;
        s.clearRect(0, 0, width, height);
        s.setTransform(this.zoom, 0, 0, this.zoom, corner.x, corner.y);
        this.pave(corner);
        this.castShade(running, at, corner);
        const cell = CELL * this.zoom;
        return {
            left: Math.max(Math.floor(-corner.x / cell), -1),
            right: Math.min(Math.floor((width - corner.x) / cell), GRID_CELLS),
            // 화면 위로 막 벗어난 줄의 발밑도 화면에 걸친다.
            top: Math.max(Math.floor(-corner.y / cell) - 1, -1),
            // 위로 뛰는 쪽의 머리가 화면에 걸치는 네 줄 아래까지 그린다.
            bottom: Math.min(Math.floor((height - corner.y) / cell) + 4, GRID_CELLS),
        };
    }
    // 그 줄의 칸에 선 것
    drawRow(y, { left, right }) {
        for (let x = left; x <= right; x++) {
            const sprite = this.cells[indexOf({ x, y })];
            if (sprite)
                this.sprites.draw(this.screen, sprite, (x + 0.5) * CELL, (y + 1) * CELL);
        }
    }
    // 다 가린 프레임에 옮기고 참을 돌려준다. 받은 판의 첫 프레임에는 가리지 않고 바로 비춘다. 먼 거리를 훑는 것도, 앞서던 만큼이 한 번에 풀리는 것도 보이지 않는다.
    turnTo(target, seconds) {
        const steps = seconds / COVER_STEP_SECONDS;
        if (this.watched === target) {
            this.cover = Math.max(this.cover - steps, 0);
            return false;
        }
        if (this.watched >= 0) {
            this.cover = Math.min(this.cover + steps, COVER_STEPS);
            if (this.cover < COVER_STEPS)
                return false;
        }
        this.watched = target;
        this.lead = { x: 0, y: 0, below: 0 };
        this.leadSpeed = { x: 0, y: 0, below: 0 };
        return true;
    }
    // from칸부터 화면을 덮을 만큼
    castStanding(from) {
        const g = this.shade;
        const { width, height } = g.canvas;
        const cell = CELL * this.zoom;
        this.shadeFrom = from;
        g.clearRect(0, 0, width, height);
        g.save();
        g.setTransform(this.zoom, 0, 0, this.zoom, -from.x * cell, -from.y * cell);
        g.beginPath();
        g.rect(0, 0, ALLEY, ALLEY);
        g.clip();
        g.fillStyle = SHADOW;
        g.fillRect(0, 0, ALLEY, HOUSE_SHADOW);
        const right = Math.min(from.x + Math.floor(width / cell), GRID_CELLS);
        const bottom = Math.min(from.y + Math.floor(height / cell), GRID_CELLS);
        // 그림자는 오른쪽으로 두 칸, 아래로 한 칸까지 뻗는다.
        for (let y = Math.max(from.y - 1, -1); y <= bottom; y++) {
            for (let x = Math.max(from.x - 2, -1); x <= right; x++) {
                const sprite = this.cells[indexOf({ x, y })];
                if (sprite)
                    this.sprites.draw(g, this.thingShades.get(sprite) ?? this.blockShade, (x + 0.5) * CELL, (y + 1) * CELL);
            }
        }
        g.restore();
    }
    castShade(running, at, corner) {
        const s = this.screen;
        const g = this.shadeNow;
        const { width, height } = s.canvas;
        const cell = CELL * this.zoom;
        const left = Math.floor(-corner.x / cell);
        const top = Math.floor(-corner.y / cell);
        if (this.shadeFrom?.x !== left || this.shadeFrom.y !== top)
            this.castStanding({ x: left, y: top });
        g.clearRect(0, 0, width, height);
        g.drawImage(this.shade.canvas, corner.x + left * cell, corner.y + top * cell);
        for (const r of running) {
            const spot = this.middle(r.id, at);
            const { x, y } = this.toScreen(spot);
            const { name, flipped } = this.pose(r, at);
            g.setTransform(this.zoom, 0, 0, this.zoom, x, y);
            g.globalAlpha = 1 - spot.up;
            this.sprites.draw(g, this.sprites.shadow(name, flipped), 0, CELL / 2 + DROP);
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
    // 땅에 멈춰 있으면 달리기의 첫 장이다. 멈춘 채 떠 있는 것은 뜬 채로 1등이 되어 내려앉는 동안이다.
    pose(r, at) {
        if (this.won)
            return { name: this.won, flipped: false };
        const { from, to } = this.trails.leg(r.id, Math.floor(at));
        if (from.air || to.air || (from === to && this.trails.place(r.id, at).up > 0))
            return this.sprites.jumping(r.look, r.dir);
        return this.sprites.running(r.look, r.dir, from === to ? 0 : at - 1);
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
        if (this.staged) {
            this.eye = { x: watched.x + this.lead.x, y: watched.y + this.lead.y };
            return;
        }
        this.eye.x = this.kept(watched.x + this.lead.x, width, this.beside, this.beside);
        this.eye.y = this.kept(watched.y + this.lead.y, height, SEEN_ABOVE_CELLS, SEEN_BELOW_CELLS + this.lead.below);
    }
    shake(me, now) {
        const out = this.effects.outs.find(({ r, crashed }) => r === me && crashed);
        if (!out)
            return;
        const { x, y } = ahead({ x: 0, y: 0 }, me.dir, shaken(now - out.since));
        this.eye = { x: this.eye.x + x, y: this.eye.y + y };
    }
    // 결과에서 비출 쪽과 그 머리 위의 연승을 판이 비운 자리의 가운데에 둔다. 따라가던 쪽이면 지금 보이는 데서 옮겨 가고, now면 바로 둔다.
    stage(r, ran, lines, spot, now, seconds) {
        const { width, height } = this.screen.canvas;
        const { h } = this.sprites.named(this.sprites.timed(r.look, "win", 0));
        const foot = (fallen(r) ? CELL / 2 - OUT_LIFT : bodyBelow(0)) * this.zoom;
        const above = r.rank === 1 && r.seat !== null ? this.hud.mark(0).height + this.hud.u : 0;
        const middle = foot - (h * this.zoom + above) / 2;
        const { x, y } = this.hud.winnerAt(ran, lines);
        const cell = CELL * this.zoom;
        const wanted = { x: (width / 2 - x) / cell, y: (height / 2 + middle - y) / cell, below: 0 };
        if (now) {
            this.lead = wanted;
            this.leadSpeed = { x: 0, y: 0, below: 0 };
        }
        else if (!this.staged)
            this.lead = { x: this.eye.x - spot.x, y: this.eye.y - spot.y, below: 0 };
        this.staged = true;
        this.moveLead(wanted, seconds);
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
        for (const axis of ["x", "y", "below"]) {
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
    // spot을 (0, 0)으로 두고 배치하는 단위로 그리게 한다.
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
            if (flipped)
                s.scale(-1, 1);
            this.sprites.draw(s, this.sprites.named(name), 0, bodyBelow(spot.up));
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
        this.sprites.draw(g, this.airShade, 0, footBelow(up));
    }
    fallenRunner(out, at, now) {
        const { r, since } = out;
        const seconds = calm.matches ? Infinity : now - since;
        const name = this.sprites.timed(r.look, "out", seconds);
        const lift = OUT_LIFT + (LIFT - OUT_LIFT) * stillUp(out, seconds);
        this.around(this.middle(r.id, at), (s) => this.sprites.draw(s, this.sprites.named(name), 0, CELL / 2 - lift));
    }
    effect(name, seconds, { x, y }, lift) {
        const sprite = this.sprites.effect(name, seconds);
        if (sprite)
            this.sprites.draw(this.screen, sprite, (x + 0.5) * CELL, (y + 0.5) * CELL - lift);
    }
    // 위로 달릴 때는 머리 위의 연승이 덮지 않게 그 바로 위에 둔다.
    arrow(me, at) {
        const spot = this.middle(me.id, at);
        const aboveStreak = (this.toScreen(spot).y - this.streakTop(me, me.streak, at)) / this.zoom + DROP + CELL / 2;
        this.around(spot, (s) => {
            s.translate(0, DROP);
            s.rotate((me.dir * Math.PI) / 2);
            this.sprites.draw(s, this.sprites.named("arrow"), 0, -(me.dir === 0 ? aboveStreak : ARROW_AHEAD_CELLS * CELL));
        });
    }
    // 창에서 그 쪽의 가운데가 있는 높이(기기의 픽셀)
    heightOf(id, at) {
        return this.toScreen(this.middle(id, at)).y;
    }
    // 머리 위의 연승. 위쪽 띠에 닿으면 멈추고, 몸까지 띠로 올라가면 함께 올라간다.
    streak(r, count, at) {
        const mark = this.hud.mark(count);
        const { x } = this.toScreen(this.middle(r.id, at));
        this.screen.drawImage(mark, x - Math.round(mark.width / 2), this.streakTop(r, count, at));
    }
    streakTop(r, count, at) {
        const { height } = this.hud.mark(count);
        const spot = this.middle(r.id, at);
        const { y } = this.toScreen(spot);
        const { h } = this.sprites.named(this.pose(r, at).name);
        const head = y + Math.round((bodyBelow(spot.up) - h) * this.zoom) - this.hud.u;
        const foot = y + (CELL / 2) * this.zoom;
        return Math.max(head, Math.min(this.hud.band + height, foot)) - height;
    }
    drawMap(running, watched, at) {
        const { map: m, u } = this.hud;
        const { width } = m.canvas;
        m.clearRect(0, 0, width, width);
        m.fillStyle = MAP_GROUND;
        m.fillRect(0, 0, width, width);
        // 따라가는 쪽이 맨 위에 보이게 마지막에 그린다.
        for (const r of [...running].sort((a, b) => Number(a === watched) - Number(b === watched))) {
            const size = (r === watched ? DOT.watched : DOT.other) * u;
            const { x, y } = this.middle(r.id, at);
            const edge = (cell) => Math.round(Math.min(Math.max((cell / GRID_CELLS) * width - size / 2, 0), width - size));
            m.fillStyle = lookOf(r.look).color;
            m.fillRect(edge(x), edge(y), size, size);
        }
    }
}
