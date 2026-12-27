// 달리는 동안 화면이 알리는 값. 앞선 판은 고쳐질 수 있어 모두 굳은 판에서 읽는다.
import type { Play } from "./path.ts";
import { ahead, type Round, type Runner } from "./round.ts";
import { fallen } from "./trails.ts";
import { NOTICE_SECONDS, POINTS_PER_CRASH, SPECTATE_AFTER_SECONDS } from "./tuning.ts";

// 부딪힌 담의 주인은 생김새 번호로 알린다.
export type Crash = "tree" | "rock" | "thing" | "edge" | "faded" | { look: number };
export type Cause = Crash | "exit";
export interface Notice { look: number; cause: Cause; until: number }

// 탈락한 뒤에는 자리와 방향이 바뀌지 않아, 부딪힌 칸은 늘 바로 앞이다.
function crashOf({ runners, things }: Round, r: Runner): Crash {
  const hit = ahead(r, r.dir);
  const here = (at: { x: number; y: number }) => at.x === hit.x && at.y === hit.y;
  // 한 칸에 함께 들어서면 나중에 든 쪽에만 상대가 적힌다.
  const other = r.crashedInto === null
    ? runners.find((o) => o.crashedInto === r.id && o.rank === r.rank && here(ahead(o, o.dir)))
    : runners[r.crashedInto]!;
  // 등수가 더 낮은 주인은 먼저 탈락해 담이 시들어 있었다.
  if (other) return (other.rank ?? 0) > r.rank! ? "faded" : { look: other.look };
  const thing = things.find(here);
  return thing ? (thing.kind === "village" ? "thing" : thing.kind) : "edge";
}

const CRASHED_INTO = { tree: "나무에", rock: "바위에", thing: "마을 물건에", edge: "맵의 벽에", faded: "시든 담에" };
// 내 결과에 적는 글. 남의 담이면 앞에 그의 얼굴이 온다.
export function crashText(crash: Crash, myLook: number) {
  const into = typeof crash === "string" ? CRASHED_INTO[crash] : crash.look === myLook ? "내 담에" : "의 담에";
  return `${into} 부딪혔다`;
}

// 한 판의 것. 판이 열릴 때마다 새로 만든다.
export class News {
  // 앞의 것부터
  notices: Notice[] = [];
  // 보이는 동안 이어 얻으면 더한다.
  gain = 0;
  // 내가 탈락했으면 부딪힌 것
  crash: Crash | null = null;
  // 방금 탈락해 구경의 안내가 아직 없다.
  fresh = false;
  private freshUntil = 0;
  private gainUntil = 0;
  private crashes = 0;
  private readonly out = new Set<Runner>();
  private readonly play: Play;

  constructor(play: Play) {
    this.play = play;
  }

  get score() {
    return this.play.me.score;
  }

  get alive() {
    return this.play.firm.round.runners.filter((r) => !fallen(r)).length;
  }

  // 굳은 판이 간 뒤에 부른다. 때는 초다.
  settle(now: number) {
    const { round } = this.play.firm;
    const until = now + NOTICE_SECONDS;
    for (const r of round.runners) {
      if (!fallen(r) || this.out.has(r)) continue;
      this.out.add(r);
      const crash = crashOf(round, r);
      this.notices.push({ look: r.look, cause: r.seat !== null && this.play.gone.includes(r.seat) ? "exit" : crash, until });
      if (r !== this.play.me) continue;
      this.crash = crash;
      this.fresh = true;
      this.freshUntil = now + SPECTATE_AFTER_SECONDS;
    }
    const { crashes } = this.play.me;
    if (crashes === this.crashes) return;
    this.gain += (crashes - this.crashes) * POINTS_PER_CRASH;
    this.gainUntil = until;
    this.crashes = crashes;
  }

  expire(now: number) {
    this.notices = this.notices.filter(({ until }) => until > now);
    if (this.gainUntil <= now) this.gain = 0;
    if (this.freshUntil <= now) this.fresh = false;
  }
}
