// 한 판. 화면과 시계를 모르고, advance()마다 모두가 한 칸씩 간다.
import {
  AI_HUNT_AHEAD_CELLS, AI_JUMPS_FOR_ROOM_TIMES, AI_POINTS_BY_WHIM, AI_POINTS_FOR_HUGGING, AI_POINTS_FOR_HUNT, AI_POINTS_FOR_STRAIGHT,
  AI_POINTS_PER_OPEN_CELL, AI_SKILLS, CELLS_PER_SECOND, CLEAR_CELLS_AROUND_START, FORESTS, GRID_CELLS, JUMP_AIR_CELLS,
  JUMPS_PER_ROUND, LONE_TREES, POINTS_FOR_FIRST, POINTS_PER_CRASH, POINTS_PER_SECOND, ROCKS, TREES_PER_FOREST,
  type Skill,
} from "./tuning.ts";

export type Dir = 0 | 1 | 2 | 3; // 위, 오른쪽, 아래, 왼쪽
export type Move = Dir | "jump";
interface Point { x: number; y: number }
interface Step extends Point { air: boolean }
interface Thing extends Point { kind: "tree" | "rock" }
// 부딪히는 것: 누군가의 담, 골목의 벽, 나무, 바위
type Wall = Runner | "edge" | Thing["kind"];

export const RUNNERS = 1 + AI_SKILLS.length;
const ZONES_ACROSS = Math.ceil(Math.sqrt(RUNNERS));
const ZONES_DOWN = Math.ceil(RUNNERS / ZONES_ACROSS);
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

// 담의 배열은 골목의 벽까지 한 겹 두른다. 그래서 바로 옆 칸은 밖인지 묻지 않아도 된다.
const ROW = GRID_CELLS + 2;
const NEIGHBORS = [-ROW, 1, ROW, -1];

const random = (n: number) => Math.floor(Math.random() * n);
export const ahead = (p: Point, dir: Dir, by = 1): Point => ({ x: p.x + DX[dir]! * by, y: p.y + DY[dir]! * by });
const inside = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < GRID_CELLS && p.y < GRID_CELLS;
const indexOf = (p: Point) => (p.y + 1) * ROW + p.x + 1;
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export class Runner {
  // 0이 사람이고 그 뒤가 AI다
  readonly id: number;
  readonly path: Step[];
  dir: Dir;
  jumps = JUMPS_PER_ROUND;
  airLeft = 0;
  crashedInto: Wall | null = null;
  readonly hunts: boolean;

  constructor(id: number, start: Point, dir: Dir) {
    this.id = id;
    this.path = [{ ...start, air: false }];
    this.dir = dir;
    this.hunts = Math.random() < (this.skill?.huntRatio ?? 0);
  }
  get skill() {
    return AI_SKILLS[this.id - 1];
  }
  get departed() {
    return this.path.length > 1;
  }
  get head() {
    return this.path[this.path.length - 1]!;
  }
}

export class Round {
  readonly runners: Runner[];
  readonly me: Runner;
  readonly things: Thing[] = [];
  private crashesIntoMe = 0;
  private readonly walls: (Wall | undefined)[] = new Array(ROW * ROW);
  // 빈칸 세기가 되풀이해 쓰는 자리. seen에는 몇 번째 세기에서 봤는지를 적는다.
  private readonly found = new Int32Array(ROW * ROW);
  private readonly seen = new Uint32Array(ROW * ROW);
  private counts = 0;

  constructor() {
    for (let i = 0; i < ROW; i++) {
      for (const at of [i, i * ROW, i * ROW + ROW - 1, (ROW - 1) * ROW + i]) this.walls[at] = "edge";
    }
    const zones = Array.from({ length: ZONES_ACROSS * ZONES_DOWN }, (_, i) => i);
    for (let i = zones.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [zones[i], zones[j]] = [zones[j]!, zones[i]!];
    }
    this.runners = zones.slice(0, RUNNERS).map((zone, id) => this.place(zone, id));
    this.me = this.runners[0]!;
    for (let i = 0; i < FORESTS; i++) this.grow(TREES_PER_FOREST, "tree");
    for (let i = 0; i < LONE_TREES; i++) this.grow(1, "tree");
    for (let i = 0; i < ROCKS; i++) this.grow(1, "rock");
  }

  private grow(size: number, kind: Thing["kind"]) {
    const spread = [{ x: random(GRID_CELLS), y: random(GRID_CELLS) }];
    while (spread.length < size) {
      const next = ahead(spread[random(spread.length)]!, random(4) as Dir);
      if (inside(next) && !spread.some((p) => distance(p, next) === 0)) spread.push(next);
    }
    for (const p of spread) {
      if (!this.open(p) || this.runners.some((r) => distance(r.head, p) < CLEAR_CELLS_AROUND_START)) continue;
      this.walls[indexOf(p)] = kind;
      this.things.push({ ...p, kind });
    }
  }

  private place(zone: number, id: number) {
    const within = (n: number, zones: number) => {
      const size = GRID_CELLS / zones;
      return Math.floor(n * size + size / 4) + random(Math.floor(size / 2));
    };
    const start = { x: within(zone % ZONES_ACROSS, ZONES_ACROSS), y: within(Math.floor(zone / ZONES_ACROSS), ZONES_DOWN) };
    const middle = GRID_CELLS / 2;
    const dir: Dir = random(2) === 0 ? (start.x < middle ? 1 : 3) : start.y < middle ? 2 : 0;
    const runner = new Runner(id, start, dir);
    this.walls[indexOf(start)] = runner;
    return runner;
  }

  get left() {
    return this.runners.filter((r) => !r.crashedInto).length;
  }
  get won() {
    return !this.me.crashedInto && this.left === 1;
  }
  get ended() {
    return this.me.crashedInto !== null || this.left === 1;
  }
  get score() {
    const seconds = Math.floor((this.me.path.length - 1) / CELLS_PER_SECOND);
    return seconds * POINTS_PER_SECOND + this.crashesIntoMe * POINTS_PER_CRASH + (this.won ? POINTS_FOR_FIRST : 0);
  }

  // 이번 걸음에 탈락한 쪽을 돌려준다.
  advance(myMove: Move) {
    const running = this.runners.filter((r) => !r.crashedInto);
    for (const r of running) this.go(r, r === this.me ? myMove : this.choose(r));
    return running.filter((r) => r.crashedInto);
  }

  private open(p: Point) {
    return !this.walls[indexOf(p)];
  }

  private go(r: Runner, move: Move) {
    if (r.airLeft === 0 && move === "jump" && r.jumps > 0) {
      r.jumps--;
      r.airLeft = JUMP_AIR_CELLS;
    } else if (r.airLeft === 0 && move !== "jump") r.dir = move;
    const air = r.airLeft > 0;
    if (air) r.airLeft--;
    const next = ahead(r.head, r.dir);
    const wall = this.walls[indexOf(next)];
    if (wall && (!air || wall === "edge")) {
      r.crashedInto = wall;
      if (wall === this.me && r !== this.me) this.crashesIntoMe++;
      return;
    }
    r.path.push({ ...next, air });
    if (!air) this.walls[indexOf(next)] = r;
  }

  private choose(r: Runner): Move {
    const { skill } = r;
    if (!skill || r.airLeft > 0) return r.dir;
    if (Math.random() < skill.mistakeRatio) {
      const dir = ((r.dir + (random(2) === 0 ? 1 : 3)) % 4) as Dir;
      if (this.open(ahead(r.head, dir))) return dir;
    }
    const target = r.hunts ? ahead(this.me.head, this.me.dir, AI_HUNT_AHEAD_CELLS) : null;
    let best = { dir: r.dir, points: -1, room: 0 };
    for (const turn of [0, 1, 3]) {
      const dir = ((r.dir + turn) % 4) as Dir;
      const next = ahead(r.head, dir);
      if (!this.open(next)) continue;
      const room = this.roomFrom(next, r, skill);
      const cramped = r.jumps > 0 && room < skill.jumpsBelowCells;
      const reach = cramped ? Math.max(room, this.roomBeyond(next, dir, room, r, skill)) : room;
      let points = reach * AI_POINTS_PER_OPEN_CELL + random(AI_POINTS_BY_WHIM);
      if (turn === 0) points += AI_POINTS_FOR_STRAIGHT;
      if (room < skill.jumpsBelowCells) points += NEIGHBORS.filter((step) => this.walls[indexOf(next) + step]).length * AI_POINTS_FOR_HUGGING;
      if (target && distance(next, target) < distance(r.head, target)) {
        points += AI_POINTS_FOR_HUNT + reach * AI_POINTS_PER_OPEN_CELL * skill.huntOverRoom;
      }
      if (points > best.points) best = { dir, points, room };
    }
    if (r.jumps > 0 && best.room < skill.jumpsBelowCells && this.roomBeyond(r.head, r.dir, best.room, r, skill) > 0) return "jump";
    return best.dir;
  }

  // from에서 dir로 담을 넘으면 갈 수 있는 빈칸의 수. 넘을 만큼 넓지 않으면 0
  private roomBeyond(from: Point, dir: Dir, room: number, r: Runner, skill: Skill) {
    const landing = ahead(from, dir, JUMP_AIR_CELLS + 1);
    if (!inside(landing) || !this.open(landing)) return 0;
    const beyond = this.roomFrom(landing, r, skill);
    return beyond > room * AI_JUMPS_FOR_ROOM_TIMES ? beyond : 0;
  }

  // r이 start로 갔을 때 닿을 수 있는 빈칸의 수
  private roomFrom(start: Point, r: Runner, { sightCells, mindsRivals }: Skill) {
    const { found, seen, walls } = this;
    this.counts += 2;
    const mine = this.counts;
    const theirs = mine + 1;
    let length = 0;
    // 상대의 머리에서도 함께 번져, 먼저 닿은 쪽의 칸이 된다.
    if (mindsRivals) for (const rival of this.runners) if (rival !== r && !rival.crashedInto) found[length++] = indexOf(rival.head);
    for (let i = 0; i < length; i++) seen[found[i]!] = theirs;
    seen[(found[length++] = indexOf(start))] = mine;
    let room = 1;
    for (let i = 0; i < length && room < sightCells; i++) {
      const from = found[i]!;
      for (const step of NEIGHBORS) {
        const next = from + step;
        if (walls[next] || seen[next]! >= mine) continue;
        seen[next] = seen[from]!;
        found[length++] = next;
        if (seen[from] === mine) room++;
      }
    }
    return Math.min(room, sightCells);
  }
}
