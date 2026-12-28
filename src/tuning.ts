// 조정 값. 게임의 느낌을 바꾸려면 이 파일만 고친다.

// 골목과 달리기
export const RUNNERS = 10;
// 8의 배수
export const GRID_CELLS = 72;
export const CELLS_PER_SECOND = 6;
// 담을 넘은 걸음부터 이만큼 지나야 다시 넘는다.
export const JUMP_COOLDOWN_SECONDS = 10;
export const JUMP_AIR_CELLS = 3;

// 지형지물. 부딪히면 탈락하고, 담처럼 넘을 수 있다.
export const FORESTS = 8;
export const TREES_PER_FOREST = 10;
export const LONE_TREES = 12;
export const ROCKS = 18;
export const VILLAGE_THINGS = 12;
export const CLEAR_CELLS_AROUND_START = 7;
// 밟고 지나가는 바닥의 꾸밈은 빈칸 이만큼에 하나쯤이다. 판정에 걸리지 않는다.
export const DECOR_EVERY_CELLS = 20;

// 방의 박자. 초당 수는 game/index.html의 data-rooms-tick과 같아야 한다.
export const TICKS_PER_SECOND = 10;
export const COUNTDOWN_SECONDS = 2;
export const RESULT_SECONDS = 5;
// 판 머리를 쓰는 차례 사이(멀티플레이 설계 2.6)
export const WRITE_STAGGER_TICKS = 5;
export const CHECK_EVERY_STEPS = 30;
// 판을 가진 사람이 이만큼 내리 없으면 다음 판을 연다. 끊겨 있는 사람이 있으면 REOPEN_WAIT_TICKS를 더 기다린다.
export const HOLDER_GRACE_TICKS = 10;
export const REOPEN_WAIT_TICKS = 30;
// 대기하는 비밀방을 이만큼마다 열어 둔다. 방은 1200박자 조용하면 닫힌다.
export const KEEP_OPEN_TICKS = 300;
// 도는 판의 기록을 청한 사람에게서 이만큼 아무것도 오지 않으면 다음 사람에게 청한다(멀티플레이 설계 2.7).
export const ASK_AGAIN_TICKS = 20;
// 혼자 할 때 박자가 시계보다 이만큼 넘게 밀리면 하던 판을 버리고 새 판을 연다. 결과가 보이는 박자보다 길어야 한다(멀티플레이 설계 3.1).
export const SOLO_BEHIND_TICKS = 150;
// 가장 긴 판(멀티플레이 설계 2.2)
export const ROUND_MAX_STEPS = 2637;

// 화면의 시계와 앞섬(멀티플레이 설계 2.3). 화면은 왕복에 여유를 더한 만큼 받은 박자보다 앞서 그린다.
// 박자 하나가 닿을 때마다 시계를 어긋난 만큼의 이 비율로 옮긴다.
export const CLOCK_FOLLOWS_RATIO = 0.02;
// 박자가 시계보다 이만큼 넘게 일찍 닿으면, 몰려온 박자가 시계를 늦춘 것으로 보고 바로 맞춘다.
export const CLOCK_SNAPS_MS = 150;
// 박자가 이만큼 끊기면 화면도 멈춘다.
export const CLOCK_WAITS_TICKS = 10;
export const LEAD_SAMPLES = 8;
export const LEAD_MARGIN_MS = 30;
export const LEAD_MARGIN_MAX_MS = 120;
export const LEAD_MARGIN_UP_MS = 20;
export const LEAD_MARGIN_DOWN_MS = 0.5;
export const LEAD_MAX_MS = 400;
export const LEAD_SLEW_MS_PER_SECOND = 20;
export const PING_MIN_MS = 400;
export const PING_MAX_MS = 600;
// 이만큼 그리지 못했으면 가렸다 연 것으로 보고 지금 자리로 건너뛴다.
export const AWAY_SECONDS = 0.5;

// 화면. 짧은 쪽에 VIEW_CELLS칸 안팎이 보인다. 줄이면 확대되고 앞이 덜 보인다.
// 확대는 계단처럼 바뀌어, 한둘만 고치면 그대로일 수 있다.
export const VIEW_CELLS = 15;
// 창의 짧은 쪽으로 달릴 때 화면을 이만큼 앞으로 밀어 앞을 더 보인다. 0이면 나는 늘 가운데에 있다.
export const VIEW_LEAD_CELLS = 2;
// 꺾은 뒤 그만큼을 옮기는 데 걸리는 시간쯤. 길수록 덜 쏠리고, 앞이 늦게 다 보인다.
export const VIEW_LEAD_SECONDS = 1;
// 내가 부딪혀 탈락하면 화면이 부딪힌 쪽으로 오가는 폭과, 다 잦아들 때까지의 시간. 폭이 0이면 흔들리지 않는다.
export const SHAKE_CELLS = 0.3;
export const SHAKE_SECONDS = 0.25;
// 탈락한 자리에 이만큼 멈췄다가 살아 있는 쪽으로 옮긴다.
export const SPECTATE_AFTER_SECONDS = 2;
// 도는 판에 온 사람에게 구경하는 까닭을 이만큼 보인다.
export const SPECTATE_REASON_SECONDS = 5;
// 옮길 때 판을 이만큼에 걸쳐 가리고, 같은 만큼에 걸쳐 연다. 한 단계마다 COVER_STEP_SECONDS다.
export const COVER_STEPS = 3;
export const COVER_STEP_SECONDS = 0.05;
// 담이 보이는 때. 0이면 칸을 떠나기 시작할 때, 1이면 한 칸을 다 간 뒤. 부딪히는 때는 어느 쪽이든 같다.
export const WALL_RISES_AFTER_CELLS: 0 | 1 = 0;

// 겹쳐 놓는 화면. 이름과 뜻은 DESIGN.md의 "Tiers", "Motion", "Color"에 있다. 길이는 u다.
export const REGULAR = { EDGE: 8, MAP: 68, JUMP_PAD: 8 };
export const SMALL = { EDGE: 6, MAP: 60, JUMP_PAD: 4 };
export const NOTICE_SECONDS = 3;
// 혼자 하는 중을 한 번 누른 뒤 이 안에 또 누르면 처음 화면으로 간다.
export const EXIT_ARM_SECONDS = 3;
// 초대 링크를 복사한 뒤 이만큼 "복사됨"을 보인다.
export const COPIED_SECONDS = 2;
// 로고가 뜨고 이만큼 지나도 덜 받았을 때만 받는 중임을 보인다.
export const PROGRESS_AFTER_SECONDS = 0.5;
export const STEP_MS = 50;
export const INK = "#25423a";
export const PAPER = "#f7f4ea";
export const MUTED = "#667068";
export const PAPER_SHADE = "#dcd8c8";
export const FIELD = "#ffffff";
export const LINE = "#1f3f36";
export const ACTION = "#3a7a40";
export const ACTION_DARK = "#1f3f36";
export const ACTION_DOWN = "#28593b";
export const ON_ACTION = "#fffdf4";
export const VALUE = "#2f7038";
export const GOOD = "#2f7038";
export const WARN = "#a02a3c";
export const SPENT = "#cfcbbc";
export const ON_SPENT = "#465249";
export const NIGHT = "#1f3f36";
// 골목이 처음 보일 때 NIGHT를 옅게 하는 단들. 마지막이 SCRIM이다.
export const VEILS = [0.9, 0.81, 0.72];
export const MINE = "#d9ebba";
export const BAR_TRACK = "#d3cfbe";
export const MAP_GROUND = "rgba(40, 89, 59, 0.72)";

// 꺾기 소리와 발걸음은 틀 때마다 빠르기와 크기(dB)를 이 안에서 아무렇게나 고른다. 바로 앞과 이보다 가까운 빠르기는 다시 뽑는다.
export const RATE_SPREAD = 0.04;
export const VOLUME_SPREAD_DB = 1.5;
export const RATE_APART = 0.013;
// 내가 탈락하면 배경음악을 이만큼(dB) 줄이고, 다음 판이 출발을 세기 시작하면 돌린다. 초는 그때마다의 시간 상수다.
export const MUSIC_LOW_DB = -8;
export const MUSIC_DOWN_SECONDS = 0.12;
export const MUSIC_UP_SECONDS = 0.25;

// 조작
export const SWIPE_PX = 18;
export const TURNS_AHEAD = 2;
// 담 넘기 버튼을 누른 채 이만큼 밀지 않으면 넘는다(떼면 바로 넘는다)
export const JUMP_PRESS_SECONDS = 0.1;

// 점수
export const POINTS_PER_SECOND = 1;
export const POINTS_PER_CRASH = 10;
export const POINTS_FOR_FIRST = 20;

// AI의 실력
export interface Skill {
  // 콘솔에만 적는다.
  name: string;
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
const STRONG: Skill = { name: "상", sightCells: 6400, mindsRivals: true, huntRatio: 1, huntOverRoom: 1, jumpsBelowCells: 300, mistakeRatio: 0 };
const MIDDLE: Skill = { name: "중", sightCells: 200, mindsRivals: false, huntRatio: 0.5, huntOverRoom: 0, jumpsBelowCells: 60, mistakeRatio: 0 };
const WEAK: Skill = { name: "하", sightCells: 40, mindsRivals: false, huntRatio: 0, huntOverRoom: 0, jumpsBelowCells: 0, mistakeRatio: 0.02 };
// 사람이 채우고 남은 자리를 앞에서부터 쓴다.
export const AI_ORDER = [WEAK, MIDDLE, WEAK, STRONG, WEAK, MIDDLE, WEAK, MIDDLE, WEAK];

// 판마다 이 가운데 아홉을 뽑는다.
export const AI_NAMES = [
  "조약돌", "돌담", "우물가", "골목길", "기와", "굴뚝", "대문", "장독", "처마", "디딤돌",
  "수국", "민들레", "도토리", "솔방울", "냉이", "토끼풀", "이끼", "버들잎", "고사리", "달맞이",
  "이슬비", "여우비", "산들바람", "아지랑이", "무지개", "된서리", "안개", "햇무리", "저녁놀", "싸락눈",
];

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
