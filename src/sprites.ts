// 리소스팀의 납품본(game/sprites/)을 읽어 그린다.
import type { Dir } from "./round.ts";

const LOAD_SECONDS = 20;
// 배치하는 단위. 그림이 한 칸에 몇 점이든 한 칸은 24이고, 화면에서는 이것의 정수 배다(#27).
export const CELL = 24;
// 햇빛이 왼쪽 위에서 온다. 높이 1의 그림자가 옮겨 가는 만큼
export const SUN = { x: 0.78, y: 0.4 };
export const SHADOW = "#b9a9d3";
// 서 있는 그림의 맨 아래에 비어 있는 줄
const EMPTY_BELOW = 2;
const SHADOW_THICKNESS = 3;

// 점으로 그린 art의 (x, y)에 있는 그림. 크기와 기준점은 배치하는 단위고, image는 화면의 크기로 바꿔 둔 것이다.
export interface Sprite { art: CanvasImageSource; x: number; y: number; w: number; h: number; ax: number; ay: number; image: HTMLCanvasElement }
interface Atlas {
  cell: number;
  sprites: Record<string, { sheet: string; x: number; y: number; w: number; h: number; ax: number; ay: number }>;
  // UI 그림에는 없다. 거리로 넘기는 동작에는 cellsPerLoop만, 시간으로 넘기는 동작에는 fps와 loop만 있다.
  animations?: Record<string, { frames: string[]; cellsPerLoop?: number; fps?: number; loop?: boolean }>;
}

export const layer = (width = 0, height = width) => Object.assign(document.createElement("canvas"), { width, height }).getContext("2d")!;

// 생김새의 번호가 줄의 차례다. color는 지도 위의 점에 쓴다.
const LOOKS = [
  { character: "fox", wall: "orange", color: "#ee7a2c" },
  { character: "pirate", wall: "red", color: "#cf3140" },
  { character: "wizard", wall: "purple", color: "#7d50c8" },
  { character: "postman", wall: "blue", color: "#5f99ec" },
  { character: "ribbon", wall: "pink", color: "#ee82b0" },
  { character: "frog", wall: "teal", color: "#4cc6a6" },
  { character: "straw", wall: "yellow", color: "#f4c232" },
  { character: "chef", wall: "white", color: "#f1e6da" },
  { character: "tophat", wall: "black", color: "#17131f" },
  { character: "bobble", wall: "sky", color: "#7dcdec" },
];
export const lookOf = (look: number) => LOOKS[look]!;
// 방향마다 쓰는 그림. 왼쪽은 오른쪽 그림을 뒤집어 쓴다.
const SIDES = ["up", "right", "down", "right"] as const;

export class Sprites {
  // 바꿔 둘 그림 모두
  private readonly all: Sprite[] = [];
  private readonly byName: Record<string, Sprite> = {};
  private readonly shadows = new Map<string, Sprite>();
  private readonly animations;
  // 배치하는 단위 하나에 드는 그림의 점. 24점 그림이면 1, 48점이면 2
  readonly dots: number;
  // 배치하는 단위 하나가 차지하는 화면의 픽셀. fit 전에는 0
  private zoom = 0;
  private readonly enlarged = layer();

  private constructor({ cell, sprites, animations = {} }: Atlas, sheets: Record<string, ImageBitmap>) {
    this.animations = animations;
    const dots = this.dots = cell / CELL;
    for (const [name, { sheet, x, y, w, h, ax, ay }] of Object.entries(sprites)) {
      this.byName[name] = this.add(sheets[sheet]!, x, y, w / dots, h / dots, ax / dots, ay / dots);
    }
  }

  static async load(name: string) {
    const get = (file: string) => fetch(`sprites/${file}`, { signal: AbortSignal.timeout(LOAD_SECONDS * 1000) });
    const atlas: Atlas = await (await get(`${name}.json`)).json();
    const files = [...new Set(Object.values(atlas.sprites).map(({ sheet }) => sheet))];
    const sheets = await Promise.all(files.map(async (file) => [file, await createImageBitmap(await (await get(file)).blob())] as const));
    return new Sprites(atlas, Object.fromEntries(sheets));
  }

  named(name: string) {
    return this.byName[name]!;
  }

  // 코드로 그리는 그림. paint는 그림의 점으로 그리고, dots는 배치하는 단위 하나에 드는 점이다.
  make(w: number, h: number, ax: number, ay: number, paint: (g: CanvasRenderingContext2D, dots: number) => void) {
    const g = layer(w * this.dots, h * this.dots);
    paint(g, this.dots);
    return this.add(g.canvas, 0, 0, w, h, ax, ay);
  }

  // 한 칸짜리 그림을 가로세로로 cells칸씩 깐 한 장
  tiled(name: string, cells: number) {
    return this.make(cells * CELL, cells * CELL, 0, 0, (g, dots) => {
      for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) this.drawArt(g, this.named(name), x * CELL * dots, y * CELL * dots);
    });
  }

  fit(zoom: number) {
    if (zoom === this.zoom) return;
    this.zoom = zoom;
    for (const s of this.all) this.resize(s);
  }

  // (x, y)는 그림의 기준점이 놓일 자리고, g의 배율은 fit에 준 것이다. 뛰는 동안의 높이는 픽셀 사이에 걸려, 픽셀에 맞춰 놓는다.
  draw(g: CanvasRenderingContext2D, s: Sprite, x: number, y: number) {
    g.drawImage(s.image, x - s.ax, Math.round((y - s.ay) * this.zoom) / this.zoom, s.w, s.h);
  }

  // 달려온 거리(칸)에 맞는 장
  running(look: number, dir: Dir, cells: number) {
    const { frames, cellsPerLoop } = this.animations[`${lookOf(look).character}-run-${SIDES[dir]}`]!;
    return { name: frames[Math.floor((cells / cellsPerLoop!) * frames.length) % frames.length]!, flipped: dir === 3 };
  }

  jumping(look: number, dir: Dir) {
    return { name: `${lookOf(look).character}-jump-${SIDES[dir]}`, flipped: dir === 3 };
  }

  // 탈락한 지, 1등 동작을 시작한 지 seconds초에 맞는 장. Infinity면 마지막 장이다.
  timed(look: number, move: "out" | "win", seconds: number) {
    const { frames, fps, loop } = this.animations[`${lookOf(look).character}-${move}`]!;
    const frame = Math.floor(seconds * fps!);
    return frames[loop && frame < Infinity ? frame % frames.length : Math.min(frame, frames.length - 1)]!;
  }

  // 한 번만 도는 효과의 seconds초에 맞는 장. 다 돌았으면 없다.
  effect(name: "crash" | "jump" | "land", seconds: number) {
    const { frames, fps } = this.animations[`effect-${name}`]!;
    const frame = frames[Math.floor(seconds * fps!)];
    return frame && this.byName[frame];
  }

  // 그 그림이 바닥에 지는 그림자. 같은 자리에 그리면 발치에서 이어진다.
  shadow(name: string, flipped = false) {
    const key = `${name} ${flipped}`;
    if (!this.shadows.has(key)) this.shadows.set(key, this.laidDown(this.named(name), flipped));
    return this.shadows.get(key)!;
  }

  // 그림의 윤곽을 발치에서 햇빛 반대쪽으로 눕힌다.
  private laidDown(s: Sprite, flipped: boolean) {
    const height = s.h - EMPTY_BELOW;
    const width = Math.ceil(s.w + height * SUN.x);
    return this.make(width, Math.ceil(height * SUN.y) + SHADOW_THICKNESS, s.ax, EMPTY_BELOW + SHADOW_THICKNESS - 1, (g, dots) => {
      g.imageSmoothingEnabled = false;
      for (let i = 0; i < SHADOW_THICKNESS * dots; i++) {
        g.setTransform(1, 0, -SUN.x, -SUN.y, height * dots * SUN.x, height * dots * SUN.y + i);
        if (flipped) g.transform(-1, 0, 0, 1, s.w * dots, 0);
        this.drawArt(g, s, 0, 0);
      }
      g.resetTransform();
      g.globalCompositeOperation = "source-in";
      g.fillStyle = SHADOW;
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    });
  }

  private add(art: CanvasImageSource, x: number, y: number, w: number, h: number, ax: number, ay: number) {
    const s: Sprite = { art, x, y, w, h, ax, ay, image: layer().canvas };
    this.all.push(s);
    if (this.zoom > 0) this.resize(s);
    return s;
  }

  // 점 그대로 zoom배로 키운 뒤 dots분의 1로 부드럽게 줄인다. 48점이면 2×2픽셀의 평균이 된다(#27).
  private resize(s: Sprite) {
    const big = this.enlarged.canvas;
    big.width = s.w * this.dots * this.zoom;
    big.height = s.h * this.dots * this.zoom;
    this.enlarged.imageSmoothingEnabled = false;
    this.enlarged.scale(this.zoom, this.zoom);
    this.drawArt(this.enlarged, s, 0, 0);
    s.image.width = s.w * this.zoom;
    s.image.height = s.h * this.zoom;
    s.image.getContext("2d")!.drawImage(big, 0, 0, s.image.width, s.image.height);
  }

  // 그림의 점으로 그린다.
  private drawArt(g: CanvasRenderingContext2D, { art, x, y, w, h }: Sprite, toX: number, toY: number) {
    const width = w * this.dots;
    const height = h * this.dots;
    g.drawImage(art, x, y, width, height, toX, toY, width, height);
  }
}
