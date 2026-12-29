import assert from "node:assert/strict";
import test from "node:test";
import { boardScale, jumpFilled, measure, placeOpening, placeResult, placeSolo } from "../src/layout.ts";
import { JUMP_COOLDOWN_STEPS } from "../src/round.ts";
import { REGULAR, RUNNERS, SMALL } from "../src/tuning.ts";

// DESIGN.md의 "Scale"과 "Tiers"의 표. 크기는 CSS px이고, 뒤는 U, 단, 알림의 수, short인가다.
const SIZES: [name: string, width: number, height: number, dpr: number, u: number, tier: object, notices: number, short: boolean][] = [
  ["세로로 든 휴대폰", 390, 844, 3, 3, REGULAR, 2, false],
  ["너비 360u 아래의 휴대폰", 430, 932, 3, 4, SMALL, 2, false],
  ["DPR 2.625를 올린 1u", 412, 915, 2.625, 3, REGULAR, 2, false],
  ["가로로 든 휴대폰", 844, 390, 3, 3, REGULAR, 3, false],
  ["태블릿", 1024, 768, 2, 4, REGULAR, 3, false],
  ["세로로 든 태블릿", 820, 1180, 2, 5, SMALL, 2, false],
  ["PC", 1440, 900, 1, 3, REGULAR, 3, false],
  ["높이 270u 아래의 틀", 358, 269, 3, 3, SMALL, 2, true],
  ["1u가 1 CSS px보다 작아지지 않는 틀", 343, 257, 2, 2, SMALL, 2, true],
  ["DPR 1.25를 올린 1u", 420, 315, 1.25, 2, SMALL, 2, true],
  ["너비의 항이 잡는 창", 639, 900, 1, 1, REGULAR, 2, false],
  ["높이가 꼭 270u인 창", 960, 540, 1, 2, REGULAR, 3, false],
];

for (const [name, width, height, dpr, u, tier, notices, short] of SIZES) {
  test(`배율과 단: ${name} ${width}×${height}(${dpr})`, () => {
    assert.deepEqual(measure(Math.round(width * dpr), Math.round(height * dpr), dpr), { u, ...tier, notices, short });
  });
}

test("담 넘기는 넘은 걸음에 비어 있고, 달리는 동안 걸음의 사이에도 차오른다", () => {
  const steps = JUMP_COOLDOWN_STEPS - 1;
  assert.equal(jumpFilled({ cooldown: steps, rank: null }, 0), 0);
  assert.equal(jumpFilled({ cooldown: steps, rank: null }, 0.5), 0.5 / steps);
  assert.equal(jumpFilled({ cooldown: 1, rank: null }, 1), 1);
  assert.equal(jumpFilled({ cooldown: 0, rank: null }, 0), 1);
});

test("담 넘기는 이기거나 탈락한 뒤 그 자리에 멈춘다", () => {
  for (const rank of [1, 4]) assert.equal(jumpFilled({ cooldown: 40, rank }, 0.9), jumpFilled({ cooldown: 40, rank }, 0));
});

// DESIGN.md의 "Checked sizes"와 "Result". 뒤는 배치, 줄의 높이, 판의 폭과 높이(u), 1등이 서는 쪽이다.
type Side = "옆" | "아래" | "뒤";
const RESULTS: [width: number, height: number, dpr: number, kind: string, row: number, w: number, h: number, side: Side][] = [
  [360, 640, 3, "regular", 24, 300, 344, "아래"], [375, 667, 2, "regular", 24, 300, 344, "아래"], [390, 844, 3, "regular", 24, 300, 344, "아래"],
  [412, 915, 2.625, "regular", 24, 300, 344, "아래"], [430, 932, 3, "regular", 24, 300, 344, "아래"],
  [640, 360, 3, "regular", 24, 300, 344, "옆"], [667, 375, 2, "regular", 24, 300, 344, "옆"], [844, 390, 3, "regular", 24, 300, 344, "옆"],
  [915, 412, 2.625, "regular", 24, 300, 344, "옆"], [932, 430, 3, "tight", 21, 300, 304, "옆"],
  [640, 310, 3, "tight", 20, 300, 294, "옆"], [667, 325, 2, "tight", 21, 300, 304, "옆"], [844, 340, 3, "tight", 23, 300, 324, "옆"],
  [915, 362, 2.625, "tight", 20, 300, 294, "옆"], [932, 380, 3, "regular", 24, 300, 344, "옆"],
  [1024, 768, 2, "regular", 24, 300, 344, "옆"], [1180, 820, 2, "tight", 21, 300, 304, "옆"],
  [820, 1180, 2, "tight", 23, 300, 324, "아래"], [810, 1080, 2, "tight", 19, 300, 284, "아래"], [1024, 1366, 2, "tight", 21, 300, 304, "아래"],
  [1280, 720, 1, "regular", 24, 300, 344, "옆"], [1280, 800, 1, "regular", 24, 300, 344, "옆"], [1920, 1080, 1, "regular", 24, 300, 344, "옆"],
  [1440, 900, 1, "tight", 19, 300, 284, "옆"], [1600, 900, 1, "tight", 19, 300, 284, "옆"], [1280, 1024, 1, "tight", 23, 300, 324, "옆"],
  [1470, 840, 2, "tight", 22, 300, 314, "옆"],
  [328, 246, 3, "line", 18, 280, 227, "뒤"], [343, 257, 2, "line", 19, 295, 237, "뒤"], [358, 269, 3, "line", 20, 300, 247, "뒤"],
  [380, 285, 2.625, "line", 18, 284, 227, "뒤"], [398, 299, 3, "tight", 18, 300, 274, "옆"],
  [409, 230, 3, "line", 17, 300, 217, "옆"], [462, 260, 3, "line", 19, 300, 237, "옆"], [498, 280, 3, "tight", 17, 300, 264, "옆"],
  [524, 295, 2, "tight", 18, 300, 274, "옆"], [551, 310, 3, "tight", 20, 300, 294, "옆"], [590, 332, 2.625, "tight", 18, 300, 274, "옆"],
  [622, 350, 3, "tight", 24, 300, 334, "옆"],
  [640, 480, 1, "regular", 24, 300, 344, "옆"], [800, 600, 1, "tight", 19, 300, 284, "옆"], [1024, 768, 1, "regular", 24, 300, 344, "옆"],
  [307, 230, 3, "line", 17, 259, 217, "뒤"],
];
for (const [width, height, dpr, kind, row, w, h, side] of RESULTS) {
  test(`결과의 판: ${width}×${height}(${dpr})`, () => {
    const W = Math.round(width * dpr), H = Math.round(height * dpr);
    const { u } = measure(W, H, dpr);
    const place = placeResult(W, H, dpr, true);
    assert.deepEqual([place.kind, place.row, place.w, place.h], [kind, row, w, h]);
    // 위로 40u 안까지 올라가고 오른쪽 끝이 소리 버튼의 자리에 닿는 판은 그 왼쪽에 선다.
    const right = (H / u - h) / 2 < 40 && (W / u + w) / 2 > W / u - 40 ? W / u - 40 : (W / u + w) / 2;
    assert.ok(Math.abs(place.x / u + w - right) <= 0.5 && Math.abs(place.y / u + h / 2 - H / u / 2) <= 0.5);
    assert.deepEqual([place.winner.x > place.x + w * u, place.winner.y > place.y + h * u], [side === "옆", side === "아래"]);
    // 내 결과의 줄이 없으면 그 줄과 사이만큼 낮고, 줄의 높이는 그대로다.
    const bare = placeResult(W, H, dpr, false);
    assert.deepEqual([bare.kind, bare.row, place.h - bare.h], [kind, row, { regular: 19, tight: 17, line: 0 }[kind]]);
    // 1등은 낮아진 판이 비운 자리의 가운데에 선다.
    if (side === "아래") assert.equal(bare.winner.y, (bare.y + bare.h * u + H) / 2);
  });
}

// AI 없는 비밀방의 판은 둘에서 열이 뛴다. 열 줄일 때 1등이 서던 자리는 줄이 적어져도 판에 가리지 않는다.
const HOLDS: Record<string, number> = { regular: 104, tight: 94, line: 47 };
for (const [width, height, dpr, , , w, , side] of RESULTS) {
  test(`둘에서 아홉 줄인 결과의 판: ${width}×${height}(${dpr})`, () => {
    const W = Math.round(width * dpr), H = Math.round(height * dpr);
    const { u } = measure(W, H, dpr);
    const strip = (49 * boardScale(W, H)) / u + 25;
    let before = placeResult(W, H, dpr, true);
    for (let lines = 9; lines >= 2; lines--) {
      const place = placeResult(W, H, dpr, true, lines);
      const room = H / u - 2 * (place.winner.y > place.y + place.h * u ? strip : 8);
      const fits = room >= 104 + lines * 24 ? "regular" : room >= 94 + lines * 17 ? "tight" : "line";
      const row = Math.min(Math.max(Math.floor((room - HOLDS[fits]!) / lines), 17), 24);
      assert.deepEqual([place.kind, place.row, place.h], [fits, row, HOLDS[fits]! + lines * row], `${lines}줄`);
      assert.ok(place.y >= 0 && place.w >= w, `${lines}줄`);
      if (side === "옆") assert.ok(place.winner.x > place.x + place.w * u, `${lines}줄`);
      if (side === "아래") assert.ok(place.winner.y > place.y + place.h * u && H - place.y - place.h * u >= H - before.y - before.h * u, `${lines}줄`);
      before = place;
    }
  });
}

// 폭 300u에서 1등은 창이 이보다 낮지 않으면 판 아래에 서고, 1u라도 낮으면 판의 뒤에 선다. DPR이 1이라 1u가 1픽셀이다.
test("결과의 판 아래에 1등이 서는 가장 낮은 창은 줄마다 17u씩 높아진다", () => {
  for (let lines = 2; lines <= RUNNERS; lines++) {
    const least = 144 + 17 * lines + (49 / 12) * 24;
    const stands = (height: number) => {
      const { y, h, winner } = placeResult(300, height, 1, true, lines);
      return winner.y > y + h;
    };
    assert.deepEqual([stands(least), stands(least - 1)], [true, false], `${lines}줄`);
  }
});

// DESIGN.md의 "Tools", "Armed solo tool"과 "Result"의 "Tools". 갈리는 폭(u)마다 양쪽을 본다. DPR이 1이고 높이가 300이라 1u가 1픽셀이다.
// 앞은 폭과 결과의 판의 위 끝이고, 뒤는 평소의 글, 한 번 누른 동안 혼자 서는가, 소리 버튼의 아래에 서는가다.
const SOLOS: [wide: number, panelTop: number | null, label: boolean, alone: boolean, below: boolean][] = [
  [479, null, false, true, false], [480, null, false, false, false], [559, null, false, false, false], [560, null, true, false, false],
  [475, 39, false, false, true], [476, 39, false, true, false], [517, 39, false, true, false], [518, 39, false, false, false],
  [599, 39, false, false, false], [600, 39, true, false, false],
  [475, 40, false, true, false], [480, 40, false, false, false], [560, 40, true, false, false],
];
for (const [wide, panelTop, label, alone, below] of SOLOS) {
  test(`혼자 하는 중: 폭 ${wide}u${panelTop === null ? "" : `, 결과의 위 끝 ${panelTop}u`}`, () => {
    assert.equal(measure(wide, 300, 1).u, 1);
    assert.deepEqual(placeSolo(wide, 300, 1, false, panelTop), { below, alone: false, label: label ? "혼자 하는 중" : "" });
    assert.deepEqual(placeSolo(wide, 300, 1, true, panelTop), { below, alone, label: "한 번 더" });
  });
}

// DESIGN.md의 "Home"과 "Private room lobby". 노치는 위, 오른쪽, 아래, 왼쪽(CSS px)이다.
const NOTCH = [47, 0, 34, 0];
const HOMES: [width: number, height: number, dpr: number, notch: number[]][] = [
  ...RESULTS.map(([width, height, dpr]): (typeof HOMES)[number] => [width, height, dpr, [0, 0, 0, 0]]),
  [390, 844, 3, NOTCH], [844, 390, 3, [0, 47, 21, 47]], [300, 220, 1, [0, 0, 0, 0]], [500, 260, 1, [0, 0, 0, 0]], [567, 320, 2, [0, 44, 21, 44]],
];
for (const [width, height, dpr, notch] of HOMES) {
  const W = Math.round(width * dpr), H = Math.round(height * dpr);
  const [top, right, bottom, left] = notch.map((side) => side * dpr) as [number, number, number, number];
  const inset = { left, top, right, bottom };
  const { u, EDGE } = measure(W, H, dpr);
  const safe = (W - left - right) / u;
  const name = `${width}×${height}(${dpr})${notch.some(Boolean) ? " 노치" : ""}`;

  test(`여는 화면과 비밀방 대기: ${name}`, () => {
    // 쓸 높이가 330u부터 보통의 판, 254u부터 낮은 판, 그 앞은 글 제목이다.
    const high = (H - top - bottom) / u - 2 * EDGE, wide = Math.floor(safe - 2 * EDGE);
    const tight = high < 330, words = high < 254;
    for (const rooms of [true, false]) {
      const place = placeOpening(W, H, dpr, inset, rooms);
      const { pad, button, space, centre, brand, controls, top: y, raised, home, typing, lobby } = place;
      assert.deepEqual([place.tight, place.words, pad, button], [tight, words, ...(tight ? [7, 46] : [11, 52])]);
      assert.deepEqual([home.w, typing.w, lobby.w], [words ? 420 : 252, 316, words ? 420 : 340].map((most) => Math.min(most, wide)));
      for (const { x, w } of [home, typing, lobby]) {
        assert.ok(Math.abs(x + (w * u) / 2 - centre) <= 1 + u / 2 && x - u >= left && x + (w + 1) * u <= W - right, `${[x / u, w]}`);
      }
      assert.equal(typing.y, Math.round(top + EDGE * u));
      // 제목의 줄, 조작, 판이 겹치지 않고 바깥 줄 1u까지 안전한 영역 안에 있다. 가장 작은 창에서는 제목의 줄이 판에 닿는다.
      const card = 2 * pad + button + (rooms ? (tight ? 1 : 2) * (space + 44) : 0);
      const logo = words ? [brand - 12 * u, brand + 12 * u] as const : [brand, brand + 72 * u] as const;
      assert.ok(logo[0] >= top && logo[1] <= raised - u && y + (card + 1) * u <= H - bottom && raised + (card + 64 + (tight ? 4 : 8) + 1) * u <= H - bottom, `${[brand / u, y / u, raised / u, card]}`);
      if (words) assert.deepEqual([controls, y], [brand, raised]);
      else assert.deepEqual([controls - 9 * u - logo[1], y - raised, y - controls - 9 * u], [12 * u, 30 * u, (tight ? 6 : 12) * u]);
      assert.ok(controls + (words ? 18 : 9) * u <= y);
      // 대기의 판은 같은 자리에 서고, 안의 것은 위에서부터 겹치지 않고 놓인다. 낮은 판에서는 코드와 링크가 한 줄이다.
      const { h, head, code, link, foot, start, side } = lobby;
      assert.deepEqual([h, start, side], tight ? [128, 44, 9] : [190, 52, 11]);
      if (rooms) assert.ok(y + (h + 1) * u <= H - bottom);
      assert.ok(head + 9 < code.y && code.y + code.h <= link + (tight ? 44 : 0) && link + 44 < foot && foot + start < h && link >= head + 9);
    }
  });
}

test("여는 화면의 배치는 쓸 높이 330u와 254u에서 갈린다", () => {
  const at = (high: number) => {
    const { tight, words } = placeOpening(400, 400, 1, { left: 0, top: 0, right: 0, bottom: 400 - 2 * REGULAR.EDGE - high }, true);
    return [tight, words];
  };
  assert.deepEqual([330, 329, 254, 253].map(at), [[false, false], [true, false], [true, false], [true, true]]);
});
