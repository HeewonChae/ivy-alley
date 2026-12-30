// 한 판의 계산. 방, 시계, 화면을 모른다. 같은 씨앗과 같은 입력이면 어디서나 같은 판이다.
import { AI_HUNT_AHEAD_CELLS, AI_JUMPS_FOR_ROOM_TIMES, AI_ORDER, AI_POINTS_BY_WHIM, AI_POINTS_FOR_HUGGING, AI_POINTS_FOR_HUNT, AI_POINTS_FOR_STRAIGHT, AI_POINTS_PER_OPEN_CELL, CELLS_PER_SECOND, CLEAR_CELLS_AROUND_START, FORESTS, GRID_CELLS, JUMP_AIR_CELLS, JUMP_COOLDOWN_SECONDS, LONE_TREES, POINTS_FOR_FIRST, POINTS_PER_CRASH, POINTS_PER_SECOND, ROCKS, RUNNERS, TREES_PER_FOREST, VILLAGE_THINGS, } from "./tuning.js";
export const JUMP_COOLDOWN_STEPS = Math.round(JUMP_COOLDOWN_SECONDS * CELLS_PER_SECOND);
const ZONES_ACROSS = 4;
const ZONES_DOWN = 3;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
// 칸의 배열은 골목의 벽까지 한 겹 두른다. 그래서 바로 옆 칸은 밖인지 묻지 않아도 된다.
const ROW = GRID_CELLS + 2;
const NEIGHBORS = [-ROW, 1, ROW, -1];
// 칸의 상태. 누군가의 담이면 그의 차례 + 1이다.
const OPEN = 0;
const EDGE = RUNNERS + 1;
const TREE = RUNNERS + 2;
const ROCK = RUNNERS + 3;
const VILLAGE_THING = RUNNERS + 4;
// 빈칸 세기가 되풀이해 쓰는 자리. seen에는 몇 번째 세기에서 봤는지를 적는다. 판에 남지 않아 모든 판이 함께 쓴다.
const found = new Int32Array(ROW * ROW);
const seen = new Uint32Array(ROW * ROW);
let counts = 0;
export const ahead = (p, dir, by = 1) => ({ x: p.x + DX[dir] * by, y: p.y + DY[dir] * by });
const inside = (p) => p.x >= 0 && p.y >= 0 && p.x < GRID_CELLS && p.y < GRID_CELLS;
const indexOf = (p) => (p.y + 1) * ROW + p.x + 1;
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
// 0 이상 1 미만(mulberry32). 하나를 뽑을 때마다 rng에 RNG_STEP을 더한다.
const RNG_STEP = 0x6d2b79f5;
function unit(rng) {
    let t = rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
}
// random(n)은 0부터 n 아래의 정수를 낸다.
export const randomFrom = (rng) => (n) => Math.floor(unit((rng = (rng + RNG_STEP) >>> 0)) * n);
// 0부터 count 아래의 수를 섞는다.
export function shuffled(count, random) {
    const all = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
        const j = random(i + 1);
        [all[i], all[j]] = [all[j], all[i]];
    }
    return all;
}
export class Runner {
    // 판의 차례. 자리 번호가 작은 사람부터이고 그 뒤가 AI다.
    id;
    // 사람의 자리 번호. AI는 null
    seat;
    skill;
    hunts;
    x;
    y;
    dir;
    // 다시 넘을 수 있을 때까지 남은 걸음
    cooldown = 0;
    airLeft = 0;
    // 지금 칸을 떠서 지난다. 이 칸에는 담이 서지 않는다.
    inAir = false;
    steps = 0;
    crashes = 0;
    // 살아 있는 동안 null
    rank = null;
    // 부딪힌 담의 주인(판의 차례). 구경할 상대만 가르고 판정에 걸리지 않아 합에 넣지 않는다.
    crashedInto = null;
    // 생김새 번호. 판정에 걸리지 않아 합에 넣지 않는다.
    look = 0;
    // 앞 판의 1등이 안고 온 점수와 연승
    carried = 0;
    streak = 0;
    constructor(id, seat, skill, hunts, start, dir) {
        this.id = id;
        this.seat = seat;
        this.skill = skill;
        this.hunts = hunts;
        this.x = start.x;
        this.y = start.y;
        this.dir = dir;
    }
    get score() {
        const seconds = Math.floor(this.steps / CELLS_PER_SECOND);
        return this.carried + seconds * POINTS_PER_SECOND + this.crashes * POINTS_PER_CRASH + (this.rank === 1 ? POINTS_FOR_FIRST : 0);
    }
}
export class Round {
    runners = [];
    cells = new Uint8Array(ROW * ROW);
    rng;
    // 이 걸음에 누가 들어선 칸
    entered = [];
    // withAi가 거짓이면 사람만 선다.
    constructor(seed, seats, withAi = true) {
        this.rng = seed;
        for (let i = 0; i < ROW; i++) {
            for (const at of [i, i * ROW, i * ROW + ROW - 1, (ROW - 1) * ROW + i])
                this.cells[at] = EDGE;
        }
        const zones = shuffled(ZONES_ACROSS * ZONES_DOWN, (n) => this.random(n));
        const people = [...seats].sort((a, b) => a - b);
        for (let id = 0; id < (withAi ? RUNNERS : people.length); id++)
            this.place(zones[id], id, people[id] ?? null, AI_ORDER[id - people.length] ?? null);
        for (let i = 0; i < FORESTS; i++)
            this.grow(TREES_PER_FOREST, TREE);
        for (let i = 0; i < LONE_TREES; i++)
            this.grow(1, TREE);
        for (let i = 0; i < ROCKS; i++)
            this.grow(1, ROCK);
        for (let i = 0; i < VILLAGE_THINGS; i++)
            this.grow(1, VILLAGE_THING);
    }
    get ended() {
        return this.runners.every((r) => r.rank !== null);
    }
    // 지형지물이 선 칸
    get things() {
        const things = [];
        this.cells.forEach((cell, i) => {
            const kind = cell === TREE ? "tree" : cell === ROCK ? "rock" : cell === VILLAGE_THING ? "village" : null;
            if (kind)
                things.push({ x: (i % ROW) - 1, y: Math.floor(i / ROW) - 1, kind });
        });
        return things;
    }
    // moves는 자리 번호로 찾고, gone은 이 걸음까지 나간 사람의 자리 번호다.
    step(moves, gone) {
        const running = this.runners.filter((r) => r.rank === null);
        const tied = [];
        const hit = [];
        this.entered = [];
        for (const r of running)
            if (r.seat !== null && gone.includes(r.seat))
                r.rank = running.length;
        for (const r of running) {
            if (r.rank !== null)
                continue;
            const next = this.go(r, r.skill ? this.choose(r, r.skill) : (moves[r.seat] ?? r.dir));
            if (next === null)
                continue;
            r.rank = running.length;
            const owner = this.runners[this.cells[next] - 1];
            if (!owner)
                continue;
            r.crashedInto = owner.id;
            hit.push(owner);
            if (!this.entered.includes(next))
                continue;
            tied.push(next);
            if (owner.rank !== null)
                continue;
            owner.rank = running.length;
            Object.assign(owner, ahead(owner, owner.dir, -1));
        }
        for (const cell of tied)
            this.cells[cell] = OPEN;
        for (const owner of hit)
            if (owner.rank === null)
                owner.crashes++;
        const left = running.filter((r) => r.rank === null);
        for (const r of left) {
            r.steps++;
            if (r.cooldown > 0)
                r.cooldown--;
        }
        if (left.length === 1)
            left[0].rank = 1;
    }
    // 판정에 걸리는 것을 32비트로 접는다. 하나만 달라도 합이 달라지도록 섞는 셈은 모두 되돌릴 수 있는 것이다.
    checksum() {
        let sum = 0;
        const mix = (value) => {
            sum = Math.imul(sum ^ value, 16777619);
            sum ^= sum >>> 15;
        };
        mix(this.rng);
        for (const cell of this.cells)
            mix(cell);
        for (const r of this.runners) {
            for (const value of [r.seat ?? -1, Number(r.hunts), r.x, r.y, r.dir, r.cooldown, r.airLeft, r.steps, r.crashes, r.rank ?? 0, r.carried, r.streak])
                mix(value);
        }
        return sum >>> 0;
    }
    copy() {
        return Object.assign(Object.create(Round.prototype), this, {
            runners: this.runners.map((r) => Object.assign(Object.create(Runner.prototype), r)),
            cells: this.cells.slice(),
        });
    }
    draw() {
        this.rng = (this.rng + RNG_STEP) >>> 0;
        return unit(this.rng);
    }
    // 0부터 n 아래의 정수
    random(n) {
        return Math.floor(this.draw() * n);
    }
    place(zone, id, seat, skill) {
        const within = (n, zones) => {
            const size = GRID_CELLS / zones;
            return Math.floor(n * size + size / 4) + this.random(Math.floor(size / 2));
        };
        const start = { x: within(zone % ZONES_ACROSS, ZONES_ACROSS), y: within(Math.floor(zone / ZONES_ACROSS), ZONES_DOWN) };
        const middle = GRID_CELLS / 2;
        const dir = this.random(2) === 0 ? (start.x < middle ? 1 : 3) : start.y < middle ? 2 : 0;
        this.runners.push(new Runner(id, seat, skill, skill !== null && this.draw() < skill.huntRatio, start, dir));
        this.cells[indexOf(start)] = id + 1;
    }
    grow(size, thing) {
        const spread = [{ x: this.random(GRID_CELLS), y: this.random(GRID_CELLS) }];
        while (spread.length < size) {
            const next = ahead(spread[this.random(spread.length)], this.random(4));
            if (inside(next) && !spread.some((p) => distance(p, next) === 0))
                spread.push(next);
        }
        for (const p of spread) {
            if (this.open(p) && this.runners.every((r) => distance(r, p) >= CLEAR_CELLS_AROUND_START))
                this.cells[indexOf(p)] = thing;
        }
    }
    open(p) {
        return this.cells[indexOf(p)] === OPEN;
    }
    // 한 칸 간다. 막혀서 가지 못하면 그 칸을 돌려준다.
    go(r, move) {
        if (move === "jump") {
            if (r.cooldown === 0) {
                r.cooldown = JUMP_COOLDOWN_STEPS;
                r.airLeft = JUMP_AIR_CELLS;
            }
        }
        else if (r.airLeft === 0)
            r.dir = move;
        const air = r.airLeft > 0;
        if (air)
            r.airLeft--;
        const to = ahead(r, r.dir);
        const next = indexOf(to);
        if (this.cells[next] !== OPEN && (!air || this.cells[next] === EDGE))
            return next;
        Object.assign(r, to);
        r.inAir = air;
        if (!air) {
            this.cells[next] = r.id + 1;
            this.entered.push(next);
        }
        return null;
    }
    choose(r, skill) {
        if (r.airLeft > 0)
            return r.dir;
        if (this.draw() < skill.mistakeRatio) {
            const dir = ((r.dir + (this.random(2) === 0 ? 1 : 3)) % 4);
            if (this.open(ahead(r, dir)))
                return dir;
        }
        const dirs = [0, 1, 3].map((turn) => ((r.dir + turn) % 4));
        const target = r.hunts ? this.targetOf(r) : null;
        // 빈칸이 없으면 이 걸음에 남이 들어선 칸으로 가서 함께 탈락한다.
        let best = { dir: dirs.find((dir) => this.entered.includes(indexOf(ahead(r, dir)))) ?? r.dir, points: -1, room: 0 };
        for (const dir of dirs) {
            const next = ahead(r, dir);
            if (!this.open(next))
                continue;
            const room = this.roomFrom(next, r, skill);
            const cramped = r.cooldown === 0 && room < skill.jumpsBelowCells;
            const reach = cramped ? Math.max(room, this.roomBeyond(next, dir, room, r, skill)) : room;
            let points = reach * AI_POINTS_PER_OPEN_CELL + this.random(AI_POINTS_BY_WHIM);
            if (dir === r.dir)
                points += AI_POINTS_FOR_STRAIGHT;
            if (room < skill.jumpsBelowCells) {
                points += NEIGHBORS.filter((by) => this.cells[indexOf(next) + by] !== OPEN).length * AI_POINTS_FOR_HUGGING;
            }
            if (target && distance(next, target) < distance(r, target)) {
                points += AI_POINTS_FOR_HUNT + reach * AI_POINTS_PER_OPEN_CELL * skill.huntOverRoom;
            }
            if (points > best.points)
                best = { dir, points, room };
        }
        if (r.cooldown === 0 && best.room < skill.jumpsBelowCells && this.roomBeyond(r, r.dir, best.room, r, skill) > 0)
            return "jump";
        return best.dir;
    }
    // 막으러 갈 곳. 가장 가까운 상대의 몇 칸 앞이고, 같이 가까우면 차례가 앞인 상대다.
    targetOf(r) {
        let nearest = null;
        for (const rival of this.runners) {
            if (rival === r || rival.rank !== null)
                continue;
            if (!nearest || distance(rival, r) < distance(nearest, r))
                nearest = rival;
        }
        return nearest && ahead(nearest, nearest.dir, AI_HUNT_AHEAD_CELLS);
    }
    // from에서 dir로 담을 넘으면 갈 수 있는 빈칸의 수. 넘을 만큼 넓지 않으면 0
    roomBeyond(from, dir, room, r, skill) {
        const landing = ahead(from, dir, JUMP_AIR_CELLS + 1);
        if (!inside(landing) || !this.open(landing))
            return 0;
        const beyond = this.roomFrom(landing, r, skill);
        return beyond > room * AI_JUMPS_FOR_ROOM_TIMES ? beyond : 0;
    }
    // r이 start로 갔을 때 닿을 수 있는 빈칸의 수
    roomFrom(start, r, { sightCells, mindsRivals }) {
        const { cells } = this;
        counts += 2;
        const mine = counts;
        const theirs = mine + 1;
        let length = 0;
        // 상대의 머리에서도 함께 번져, 먼저 닿은 쪽의 칸이 된다.
        if (mindsRivals)
            for (const rival of this.runners)
                if (rival !== r && rival.rank === null)
                    found[length++] = indexOf(rival);
        for (let i = 0; i < length; i++)
            seen[found[i]] = theirs;
        seen[(found[length++] = indexOf(start))] = mine;
        let room = 1;
        for (let i = 0; i < length && room < sightCells; i++) {
            const from = found[i];
            for (const by of NEIGHBORS) {
                const next = from + by;
                if (cells[next] !== OPEN || seen[next] >= mine)
                    continue;
                seen[next] = seen[from];
                found[length++] = next;
                if (seen[from] === mine)
                    room++;
            }
        }
        return Math.min(room, sightCells);
    }
}
