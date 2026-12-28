// 달리는 동안 화면이 알리는 값. 앞선 판은 고쳐질 수 있어 모두 굳은 판에서 읽는다.
import type { Play, Result } from "./path.ts";
import { ahead, type Round, type Runner } from "./round.ts";
import type { Sound } from "./speaker.ts";
import { fallen } from "./trails.ts";
import { NOTICE_SECONDS, POINTS_FOR_FIRST, POINTS_PER_CRASH, SPECTATE_AFTER_SECONDS, SPECTATE_REASON_SECONDS } from "./tuning.ts";

// 부딪힌 담의 주인은 생김새 번호로 알린다.
export type Cause = "tree" | "rock" | "thing" | "edge" | "faded" | "exit" | { look: number };
export interface Notice { look: number; cause: Cause; until: number }

// 탈락한 뒤에는 자리와 방향이 바뀌지 않아, 부딪힌 칸은 늘 바로 앞이다.
export function causeOf({ runners, things }: Round, r: Runner, left: boolean): Cause {
  if (left) return "exit";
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

// 이 방문 동안 결과에 나온 내 점수 가운데 가장 큰 것. best는 앞 결과까지의 것이다.
export const bestWith = ({ lines }: Result, best: number) => Math.max(best, ...lines.filter(({ mine }) => mine).map(({ score }) => score));

// 한 판의 것. 판이 열릴 때마다 새로 만든다.
export class News {
  // 앞의 것부터
  notices: Notice[] = [];
  // 보이는 동안 이어 얻으면 더한다.
  gain = 0;
  // 방금 탈락해 구경의 안내가 아직 없다.
  fresh = false;
  // 굳은 판이 낸 소리. Cues가 틀고 비운다.
  readonly sounds = new Set<Sound>();
  private freshUntil = 0;
  private gainUntil = 0;
  private crashes = 0;
  // 이미 알린 탈락
  private readonly out: Set<Runner>;
  private readonly play: Play;
  // 지켜보는 판이 처음 보인 때
  private seenAt: number | null = null;

  // 받은 판에서 이미 탈락해 있던 쪽은 알리지 않는다.
  constructor(play: Play) {
    this.play = play;
    this.out = new Set(play.firm.round.runners.filter(fallen));
  }

  // 1등 점수는 결과에서만 보인다. 지켜보는 판에는 내 점수가 없다.
  get score() {
    const { me } = this.play;
    return me && (me.rank === 1 ? me.score - POINTS_FOR_FIRST : me.score);
  }

  get alive() {
    return this.play.firm.round.runners.filter((r) => !fallen(r)).length;
  }

  // 굳은 판이 간 뒤에 부른다. 때는 초다.
  settle(now: number) {
    const { me, firm: { round } } = this.play;
    const until = now + NOTICE_SECONDS;
    for (const r of round.runners) {
      if (!fallen(r) || this.out.has(r)) continue;
      this.out.add(r);
      this.notices.push({ look: r.look, cause: causeOf(round, r, r.seat !== null && this.play.gone.includes(r.seat)), until });
      this.sounds.add(r === me ? "out" : me && r.crashedInto === me.id && !fallen(me) ? "hit" : "fall");
      if (r !== me) continue;
      this.fresh = true;
      this.freshUntil = now + SPECTATE_AFTER_SECONDS;
    }
    if (round.ended && round.runners.some(({ rank }) => rank === 1)) this.sounds.add("win");
    const crashes = me?.crashes ?? 0;
    if (crashes === this.crashes) return;
    this.gain += (crashes - this.crashes) * POINTS_PER_CRASH;
    this.gainUntil = until;
    this.crashes = crashes;
  }

  // 구경하는 까닭을 보이는 동안인가. 판이 보이는 프레임마다 부른다.
  explains(now: number) {
    if (this.play.me) return false;
    this.seenAt ??= now;
    return now < this.seenAt + SPECTATE_REASON_SECONDS;
  }

  expire(now: number) {
    this.notices = this.notices.filter(({ until }) => until > now);
    if (this.gainUntil <= now) this.gain = 0;
    if (this.freshUntil <= now) this.fresh = false;
  }
}
