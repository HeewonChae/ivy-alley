// 코드로 적은 픽셀 그림. 글자 하나가 픽셀 하나이고, 점은 비운다.
export const OUTLINE = "#2b1d18";

interface Look { color: string; eye: string; hat: string[] }

// 첫째가 사람이다. 그 뒤로는 tuning.ts의 AI_SKILLS와 같은 차례로 붙는다.
export const LOOKS: Look[] = [
  { color: "#f07a2e", eye: OUTLINE, hat: ["oo........oo", "oco......oco", "occo....occo", "occcooooccco", "occcccccccco"] }, // 뾰족 귀
  { color: "#d8404c", eye: OUTLINE, hat: [".w........w.", "owo......owo", "owwo....owwo", ".owoooooowo.", "occcccccccco"] }, // 뿔
  { color: "#8b57d0", eye: OUTLINE, hat: [".....oo.....", "....oddo....", "...oddddo...", "..oddyyddo..", "oooooooooooo"] }, // 고깔
  { color: "#3b78dc", eye: OUTLINE, hat: ["............", ".ooo....ooo.", "ocrco..ocrco", "occcooooccco", "occcccccccco"] }, // 둥근 귀
  { color: "#f08cbc", eye: OUTLINE, hat: ["..oo....oo..", ".ocro..orco.", ".ocro..orco.", ".occoooocco.", "occcccccccco"] }, // 긴 귀
  { color: "#17a398", eye: OUTLINE, hat: [".....yy.....", ".....yy.....", ".....oo.....", ".oooooooooo.", "occcccccccco"] }, // 더듬이
  { color: "#f2d544", eye: OUTLINE, hat: ["....o.o.....", "...ororo....", "...orrro....", "..oooooooo..", "occcccccccco"] }, // 볏
  { color: "#f3efe2", eye: OUTLINE, hat: ["..oo.oo.oo..", ".owwowwowwo.", "owwwwwwwwwwo", "owwwwwwwwwwo", "occcccccccco"] }, // 곱슬
  { color: "#4a4a5c", eye: "#fff6dc", hat: ["...oooooo...", "...oddddo...", "...orrrro...", ".oooooooooo.", "occcccccccco"] }, // 중절모
  { color: "#7fd8f0", eye: OUTLINE, hat: [".....oo.....", "....oclo....", "...occlco...", "..occcccco..", ".occcccccco."] }, // 물방울
];
const FACE_AND_BODY = [
  "occkcccckcco", "occkcccckcco", "ocrccccccrco", ".occllllcco.", ".odccccccdo.", "..ooo..ooo..",
];

const TREE = [
  "..oooo..", ".ogGGgo.", "ogGGGGgo", "oGGggGGo", "ogGGGGdo", "odgGGgdo", "oddggddo", ".oddddo.", "...bb...", "..obbo..",
];
const ROCK = ["..oooo..", ".osSSso.", "osSSssso", "osSsssto", "osssstto", "osssttto", "otttttto", ".oooooo."];
const NATURE = {
  o: OUTLINE, g: "#3f8a4a", G: "#63b05a", d: "#28604a", b: "#7a4526", s: "#a49c98", S: "#cfc8c0", t: "#756c6c",
};

// 색을 흰색(amount > 0)이나 검은색(amount < 0) 쪽으로 옮긴다.
export function shaded(color: string, amount: number) {
  const to = amount > 0 ? 255 : 0;
  const parts = [1, 3, 5].map((at) => {
    const from = parseInt(color.slice(at, at + 2), 16);
    return Math.round(from + (to - from) * Math.abs(amount));
  });
  return `rgb(${parts.join(",")})`;
}

function drawn(rows: string[], colors: Record<string, string>) {
  const canvas = document.createElement("canvas");
  canvas.width = rows[0]!.length;
  canvas.height = rows.length;
  const g = canvas.getContext("2d")!;
  rows.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === ".") return;
    g.fillStyle = colors[pixel]!;
    g.fillRect(x, y, 1, 1);
  }));
  return canvas;
}

export const treePicture = () => drawn(TREE, NATURE);
export const rockPicture = () => drawn(ROCK, NATURE);
export const runnerPicture = ({ color, eye, hat }: Look) =>
  drawn([...hat, ...FACE_AND_BODY], {
    o: OUTLINE, c: color, l: shaded(color, 0.45), d: shaded(color, -0.3), k: eye, r: "#f2707a", w: "#fffaf0", y: "#ffd84a",
  });

// 골목 밖의 숲. 달리는 곳과 헷갈리지 않게 어둡다.
export function forestPicture(size: number) {
  const tree = treePicture();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = NATURE.d;
  g.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += tree.width) {
    for (let x = 0; x < size; x += tree.width) g.drawImage(tree, x, y);
  }
  g.fillStyle = "rgba(24, 44, 34, 0.6)";
  g.fillRect(0, 0, size, size);
  return canvas;
}
