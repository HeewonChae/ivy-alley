// 조정 값. 게임의 느낌을 바꾸려면 이 파일만 고친다.

// 골목과 달리기
export const RUNNERS = 10;
export const GRID_CELLS = 72;
export const CELLS_PER_SECOND = 6;
export const JUMPS_PER_ROUND = 3;
export const JUMP_AIR_CELLS = 3;

// 지형지물. 부딪히면 탈락하고, 담처럼 넘을 수 있다.
export const FORESTS = 8;
export const TREES_PER_FOREST = 10;
export const LONE_TREES = 12;
export const ROCKS = 18;
export const VILLAGE_THINGS = 12;
export const CLEAR_CELLS_AROUND_START = 7;

// 점수
export const POINTS_PER_SECOND = 1;
export const POINTS_PER_CRASH = 10;
export const POINTS_FOR_FIRST = 20;

// AI의 실력
export interface Skill {
  // 앞으로 갈 수 있는 칸을 여기까지만 센다. 작을수록 막다른 곳을 늦게 안다.
  sightCells: number;
  // 참이면 상대가 먼저 닿을 칸은 빼고 센다. 갇히기 전에 넓은 쪽을 차지한다.
  mindsRivals: boolean;
  // 판마다 이 비율로 가장 가까운 상대의 앞을 가로막으러 간다.
  huntRatio: number;
  // 막으러 가는 쪽의 빈칸을 이 비율만큼 더 쳐 준다. 클수록 제 자리를 내주고 바짝 온다.
  huntOverRoom: number;
  // 갈 수 있는 칸이 이보다 적으면 담을 넘을 곳을 찾는다.
  jumpsBelowCells: number;
  // 한 칸마다 이 비율로 아무 쪽으로나 꺾는다.
  mistakeRatio: number;
}
const STRONG: Skill = { sightCells: 6400, mindsRivals: true, huntRatio: 1, huntOverRoom: 1, jumpsBelowCells: 300, mistakeRatio: 0 };
const MIDDLE: Skill = { sightCells: 200, mindsRivals: false, huntRatio: 0.5, huntOverRoom: 0, jumpsBelowCells: 60, mistakeRatio: 0 };
const WEAK: Skill = { sightCells: 40, mindsRivals: false, huntRatio: 0, huntOverRoom: 0, jumpsBelowCells: 0, mistakeRatio: 0.02 };
// 사람이 채우고 남은 자리를 앞에서부터 쓴다.
export const AI_ORDER = [MIDDLE, STRONG, WEAK, MIDDLE, WEAK, MIDDLE, STRONG, WEAK, MIDDLE];

// AI가 길을 고르는 법. 점수가 가장 높은 쪽으로 간다.
export const AI_POINTS_PER_OPEN_CELL = 4;
export const AI_POINTS_FOR_STRAIGHT = 14;
export const AI_POINTS_BY_WHIM = 12;
// 좁은 곳에서는 막힌 칸에 붙어 빈칸을 아껴 쓴다(옆의 막힌 칸 하나마다)
export const AI_POINTS_FOR_HUGGING = 3;
export const AI_POINTS_FOR_HUNT = 26;
export const AI_HUNT_AHEAD_CELLS = 5;
// 내려앉을 곳의 빈칸이 지금보다 이 배수를 넘을 때만 넘는다
export const AI_JUMPS_FOR_ROOM_TIMES = 2;
