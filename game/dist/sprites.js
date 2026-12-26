const LOAD_SECONDS = 20;
// 햇빛이 왼쪽 위에서 온다. 높이 1점의 그림자가 옮겨 가는 점
export const SUN = { x: 0.78, y: 0.4 };
export const SHADOW = "#b9a9d3";
// 서 있는 그림의 맨 아래에 비어 있는 줄
const EMPTY_BELOW = 2;
const SHADOW_THICKNESS = 3;
// color는 지도 위의 점에 쓴다.
const LOOKS = [
    { character: "wizard", wall: "purple", color: "#8b57d0" },
    { character: "postman", wall: "blue", color: "#3b78dc" },
];
export const lookOf = (id) => LOOKS[id % LOOKS.length];
export class Sprites {
    shadows = new Map();
    atlas;
    sheets;
    constructor(atlas, sheets) {
        this.atlas = atlas;
        this.sheets = sheets;
    }
    static async load() {
        const answer = await fetch("sprites/sprites.json", { signal: AbortSignal.timeout(LOAD_SECONDS * 1000) });
        const atlas = await answer.json();
        const sheets = {};
        for (const { sheet } of Object.values(atlas.sprites)) {
            if (sheets[sheet])
                continue;
            sheets[sheet] = new Image();
            sheets[sheet].src = `sprites/${sheet}`;
        }
        await Promise.all(Object.values(sheets).map((image) => image.decode()));
        return new Sprites(atlas, sheets);
    }
    named(name) {
        return this.atlas.sprites[name];
    }
    // (x, y)는 그림의 기준점이 놓일 자리다.
    draw(g, s, x, y) {
        g.drawImage(this.sheets[s.sheet], s.x, s.y, s.w, s.h, x - s.ax, y - s.ay, s.w, s.h);
    }
    // 달려온 거리(칸)에 맞는 장. 왼쪽은 오른쪽 그림을 뒤집어 쓴다.
    running(id, dir, cells) {
        const { frames, cellsPerLoop } = this.atlas.animations[`${lookOf(id).character}-run-${["up", "right", "down", "right"][dir]}`];
        return { name: frames[Math.floor((cells / cellsPerLoop) * frames.length) % frames.length], flipped: dir === 3 };
    }
    drawShadow(g, name, x, y, flipped = false) {
        const s = this.named(name);
        const key = `${name} ${flipped}`;
        if (!this.shadows.has(key))
            this.shadows.set(key, this.laidDown(s, flipped));
        g.drawImage(this.shadows.get(key), x - s.ax, y - EMPTY_BELOW - (SHADOW_THICKNESS - 1));
    }
    // 그림의 윤곽을 발치에서 햇빛 반대쪽으로 눕힌다.
    laidDown(s, flipped) {
        const height = s.h - EMPTY_BELOW;
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(s.w + height * SUN.x);
        canvas.height = Math.ceil(height * SUN.y) + SHADOW_THICKNESS;
        const g = canvas.getContext("2d");
        g.imageSmoothingEnabled = false;
        for (let i = 0; i < SHADOW_THICKNESS; i++) {
            g.setTransform(1, 0, -SUN.x, -SUN.y, height * SUN.x, height * SUN.y + i);
            if (flipped)
                g.transform(-1, 0, 0, 1, s.w, 0);
            this.draw(g, s, s.ax, s.ay);
        }
        g.resetTransform();
        g.globalCompositeOperation = "source-in";
        g.fillStyle = SHADOW;
        g.fillRect(0, 0, canvas.width, canvas.height);
        return canvas;
    }
}
