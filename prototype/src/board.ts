// 골목과 지도를 그린다. 한 칸은 8×8 픽셀이고, 그 픽셀 하나를 화면의 점 여러 개로 늘려 굵게 보인다.
import { forestPicture, LOOKS, OUTLINE, rockPicture, runnerPicture, shaded, treePicture } from "./looks.ts";
import { ahead, RUNNERS, type Round, type Runner } from "./round.ts";
import { GRID_CELLS, MAP_SHOWS_WALLS, VIEW_CELLS, VIEW_LEAD_CELLS, VIEW_LEAD_SECONDS } from "./tuning.ts";

const CELL = 8;
// 한 칸은 화면에서 이 점의 정수 배로만 커진다. 16점짜리 그림으로 바꿔 끼워도 흐려지지 않는다.
const CELL_STEP = 16;
const FENCE_WIDTH = 4;
// 골목 밖에 그려 두는 숲의 두께(칸)
const OUTSIDE_CELLS = 8;
const SIZE = (GRID_CELLS + OUTSIDE_CELLS * 2) * CELL;
const LIFT = 6;

const GRASS = "#8fab66";
const TUFTS = ["#9db873", "#829e5c", "#dfe0b0"];
const FENCE = "#6b3a22";
const CREAM = "#fff6dc";
const FALLEN = "#857a6b";
const MAP_GROUND = "#4d6a48";

interface Spot { x: number; y: number }

const toPixel = (cell: number) => (OUTSIDE_CELLS + cell) * CELL;

export class Board {
  private readonly screen: CanvasRenderingContext2D;
  private readonly map: CanvasRenderingContext2D;
  // 풀밭, 나무, 담까지 그려 둔 골목 전체. 바뀐 칸만 덧그린다.
  private readonly world = document.createElement("canvas").getContext("2d")!;
  private readonly pictures = LOOKS.slice(0, RUNNERS).map(runnerPicture);
  private readonly tree = treePicture();
  private readonly rock = rockPicture();
  private readonly forest = forestPicture(SIZE);
  // 굵은 픽셀 하나가 차지하는 화면의 점
  private zoom = 1;
  // 좌우로 골목 밖을 이만큼(칸) 더 보인다. 구석에 겹친 지도, 글자, 버튼이 가장자리를 달리는 나를 가리지 않게 한다.
  private beside = 0;
  private eye: Spot = { x: 0, y: 0 };
  // 화면의 가운데가 나보다 앞선 만큼(칸)
  private lead: Spot = { x: 0, y: 0 };
  private leadSpeed: Spot = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, map: HTMLCanvasElement) {
    this.screen = canvas.getContext("2d")!;
    this.map = map.getContext("2d")!;
    this.world.canvas.width = this.world.canvas.height = SIZE;
    this.fit();
  }

  // 캔버스는 크기를 바꾸면 지워진다. 빈 화면이 나가지 않게 그리기 바로 앞에서만 부른다.
  private fit() {
    const { canvas } = this.screen;
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    const height = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    const times = Math.max(1, Math.round(Math.min(width, height) / (VIEW_CELLS * CELL_STEP)));
    this.zoom = (times * CELL_STEP) / CELL;
    const covered = (this.map.canvas.getBoundingClientRect().right * devicePixelRatio) / this.zoom / CELL;
    this.beside = Math.min(covered + 1, OUTSIDE_CELLS);
  }

  open(round: Round) {
    const w = this.world;
    const alley = GRID_CELLS * CELL;
    w.drawImage(this.forest, 0, 0);
    w.fillStyle = FENCE;
    w.fillRect(toPixel(0) - FENCE_WIDTH, toPixel(0) - FENCE_WIDTH, alley + FENCE_WIDTH * 2, alley + FENCE_WIDTH * 2);
    w.fillStyle = GRASS;
    w.fillRect(toPixel(0), toPixel(0), alley, alley);
    for (let i = 0; i < GRID_CELLS * GRID_CELLS; i++) {
      w.fillStyle = TUFTS[i % TUFTS.length]!;
      const at = () => toPixel(Math.floor(Math.random() * GRID_CELLS * CELL) / CELL);
      w.fillRect(at(), at(), 1, 1);
    }
    // 위로 삐져나온 나무 끝이 뒤의 나무를 가리도록 위에서부터 그린다.
    for (const thing of [...round.things].sort((a, b) => a.y - b.y)) {
      const picture = thing.kind === "tree" ? this.tree : this.rock;
      w.drawImage(picture, toPixel(thing.x), toPixel(thing.y) + CELL - picture.height);
    }
    this.lead = this.wantedLead(round.me);
    this.leadSpeed = { x: 0, y: 0 };
  }

  // 모두가 한 칸 간 뒤에 부른다. fallen은 이번에 탈락한 쪽이다.
  step(round: Round, fallen: Runner[]) {
    for (const r of round.runners) {
      const left = r.path[r.path.length - 2];
      if (!r.crashedInto && left && !left.air) this.wall(left, LOOKS[r.id]!.color);
    }
    for (const r of fallen) {
      for (const cell of r.path) if (!cell.air) this.wall(cell, FALLEN);
      this.cross(r.head);
    }
  }

  private wall(cell: Spot, color: string) {
    const w = this.world;
    const x = toPixel(cell.x);
    const y = toPixel(cell.y);
    w.fillStyle = color;
    w.fillRect(x, y, CELL, CELL);
    w.fillStyle = shaded(color, 0.35);
    w.fillRect(x + 1, y + 1, 3, 2);
    w.fillRect(x + 5, y + 3, 2, 2);
    w.fillStyle = shaded(color, -0.3);
    w.fillRect(x, y + CELL - 2, CELL, 2);
    w.fillRect(x + 2, y + 4, 2, 1);
  }

  private cross(cell: Spot) {
    this.world.fillStyle = OUTLINE;
    for (let i = 0; i < 4; i++) {
      this.world.fillRect(toPixel(cell.x) + i * 2, toPixel(cell.y) + i * 2, 2, 2);
      this.world.fillRect(toPixel(cell.x) + 6 - i * 2, toPixel(cell.y) + i * 2, 2, 2);
    }
  }

  // progress: 이번 칸을 얼마나 왔는가(0~1)
  draw(round: Round, progress: number, seconds: number) {
    this.fit();
    this.moveLead(this.wantedLead(round.me), seconds);
    this.follow(this.middle(round.me, progress));
    const s = this.screen;
    const { width, height } = s.canvas;
    s.imageSmoothingEnabled = false;
    s.clearRect(0, 0, width, height);
    const corner = this.toScreen({ x: -OUTSIDE_CELLS, y: -OUTSIDE_CELLS });
    s.drawImage(this.world.canvas, corner.x, corner.y, SIZE * this.zoom, SIZE * this.zoom);
    for (const r of round.runners) if (!r.crashedInto) this.runner(r, progress);
    if (!round.me.departed || round.me.crashedInto) this.bracket(round.me);
    if (!round.me.departed) this.arrow(round.me);
    this.drawMap(round, progress);
  }

  private middle(r: Runner, progress: number): Spot {
    const to = r.head;
    const from = r.crashedInto ? to : (r.path[r.path.length - 2] ?? to);
    return { x: from.x + (to.x - from.x) * progress + 0.5, y: from.y + (to.y - from.y) * progress + 0.5 };
  }

  // 앞이 덜 보이는 짧은 쪽으로 달릴 때만 앞선다. 긴 쪽은 앞서지 않아도 앞이 넉넉하다.
  private wantedLead(me: Runner): Spot {
    const { width, height } = this.screen.canvas;
    const alongShortSide = (me.dir % 2 === 0) === width > height;
    return ahead({ x: 0, y: 0 }, me.dir, alongShortSide ? VIEW_LEAD_CELLS : 0);
  }

  // 내 자리는 늦지 않게 따라간다. 늦으면 꺾을 때마다 화면이 쏠린다.
  private follow(me: Spot) {
    const { width, height } = this.screen.canvas;
    this.eye.x = this.kept(me.x + this.lead.x, width, this.beside);
    this.eye.y = this.kept(me.y + this.lead.y, height, FENCE_WIDTH / CELL);
  }

  // 골목 밖이 outside칸 넘게 보이지 않게 멈춘다. 골목이 화면보다 작으면 가운데에 둔다.
  private kept(center: number, length: number, outside: number) {
    const nearest = length / this.zoom / CELL / 2 - outside;
    return nearest * 2 >= GRID_CELLS ? GRID_CELLS / 2 : Math.min(Math.max(center, nearest), GRID_CELLS - nearest);
  }

  // 출렁이지 않는 용수철로 옮긴다. 꺾어도 화면이 갑자기 밀리지 않는다.
  private moveLead(target: Spot, seconds: number) {
    const pull = 2 / Math.max(VIEW_LEAD_SECONDS, 0.001);
    const fade = Math.exp(-pull * seconds);
    for (const axis of ["x", "y"] as const) {
      const gap = this.lead[axis] - target[axis];
      const change = (this.leadSpeed[axis] + pull * gap) * seconds;
      this.leadSpeed[axis] = (this.leadSpeed[axis] - pull * change) * fade;
      this.lead[axis] = target[axis] + (gap + change) * fade;
    }
  }

  private toScreen(spot: Spot): Spot {
    const { width, height } = this.screen.canvas;
    const at = (cell: number, eye: number, length: number) => Math.round(length / 2 + (cell - eye) * CELL * this.zoom);
    return { x: at(spot.x, this.eye.x, width), y: at(spot.y, this.eye.y, height) };
  }

  // spot을 (0, 0)으로 두고 굵은 픽셀 단위로 그리게 한다.
  private around(spot: Spot, paint: (s: CanvasRenderingContext2D) => void) {
    const { x, y } = this.toScreen(spot);
    this.screen.setTransform(this.zoom, 0, 0, this.zoom, x, y);
    paint(this.screen);
    this.screen.resetTransform();
  }

  private runner(r: Runner, progress: number) {
    const picture = this.pictures[r.id]!;
    const from = r.path[r.path.length - 2] ?? r.head;
    const lift = LIFT * ((from.air ? 1 - progress : 0) + (r.head.air ? progress : 0));
    this.around(this.middle(r, progress), (s) => {
      const left = -picture.width / 2;
      const top = -picture.height / 2 - 1 - lift;
      s.fillStyle = "rgba(43, 29, 24, 0.35)";
      s.fillRect(left + 2, picture.height / 2 - 2, picture.width - 4, 2);
      s.drawImage(picture, left, top);
      if (r.skill) this.marks(s, top - 4, r.skill.marks);
    });
  }

  // 머리 위의 점. 많을수록 잘하는 AI다.
  private marks(s: CanvasRenderingContext2D, top: number, count: number) {
    const left = -(count * 3 - 1) / 2;
    s.fillStyle = OUTLINE;
    s.fillRect(left - 1, top - 1, count * 3 + 1, 4);
    s.fillStyle = "#ffd84a";
    for (let i = 0; i < count; i++) s.fillRect(left + i * 3, top, 2, 2);
  }

  private arrow(me: Runner) {
    this.around(this.middle(me, 1), (s) => {
      s.rotate((me.dir * Math.PI) / 2);
      s.fillStyle = CREAM;
      for (let i = 0; i < 4; i++) s.fillRect(i - 4, -12 - i, 8 - i * 2, 1);
    });
  }

  // 출발하기 전과 탈락했을 때 내가 어디 있는지 네 귀퉁이로 짚는다.
  private bracket(me: Runner) {
    this.around(this.middle(me, 1), (s) => {
      s.fillStyle = CREAM;
      for (let i = 0; i < 4; i++) {
        s.rotate(Math.PI / 2);
        s.fillRect(-11, -11, 5, 2);
        s.fillRect(-11, -11, 2, 5);
      }
    });
  }

  private drawMap(round: Round, progress: number) {
    const m = this.map;
    const { width } = m.canvas;
    const alley = GRID_CELLS * CELL;
    m.fillStyle = MAP_GROUND;
    m.fillRect(0, 0, width, width);
    if (MAP_SHOWS_WALLS) m.drawImage(this.world.canvas, toPixel(0), toPixel(0), alley, alley, 0, 0, width, width);
    // 내가 맨 위에 보이게 뒤에서부터 그린다.
    for (let i = round.runners.length - 1; i >= 0; i--) {
      const r = round.runners[i]!;
      if (r.crashedInto) continue;
      const mine = r === round.me;
      const size = mine ? 30 : 22;
      const { x, y } = this.middle(r, progress);
      const at = (cell: number) => Math.min(Math.max((cell / GRID_CELLS) * width - size / 2, 0), width - size);
      m.fillStyle = mine ? CREAM : OUTLINE;
      m.fillRect(at(x), at(y), size, size);
      m.fillStyle = LOOKS[r.id]!.color;
      m.fillRect(at(x) + 4, at(y) + 4, size - 8, size - 8);
    }
  }
}
