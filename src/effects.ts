// 부딪힘, 뛰는 순간, 착지의 효과가 언제 어느 칸에 보이는가. 그림은 모른다. 규칙은 기획서의 "사건의 반응"에 있다.
import { JUMP_COOLDOWN_STEPS, type Round, type Runner } from "./round.ts";
import { fallen, type Spot, type Trails } from "./trails.ts";
import { CELLS_PER_SECOND, SHAKE_CELLS, SHAKE_SECONDS } from "./tuning.ts";

// 탈락한 쪽. since는 처음 그린 때(초)고 up은 그때 떠 있던 만큼이다. 방에서 나갔으면 crashed가 거짓이다.
export interface Out { r: Runner; crashed: boolean; since: number; up: number }
// 한 사람의 뜀이나 착지. step은 그 일이 있는 걸음, since는 첫 장의 때(걸음)고, 길에서 없어졌으면 there가 거짓이다.
export interface Dust extends Spot { id: number; move: "jump" | "land"; step: number; since: number; raised: boolean; there: boolean }

// 떠 있다 탈락한 몸이 아직 떠 있는 만큼. 내려앉을 때와 같은 빠르기로 내린다.
export function stillUp({ up }: Out, seconds: number) {
  const air = Math.max(1 - seconds * CELLS_PER_SECOND, 0);
  return up * air * (2 - air);
}

// 내가 부딪힌 지 seconds초에 화면이 부딪힌 쪽으로 밀린 만큼(칸). 두 번 오간다.
export function shaken(seconds: number) {
  const gone = Math.min(seconds / SHAKE_SECONDS, 1);
  return SHAKE_CELLS * (1 - gone) * Math.sin(gone * 4 * Math.PI);
}

// 한 판의 것. 판이 열릴 때마다 새로 만든다.
export class Effects {
  readonly outs: Out[] = [];
  readonly dusts: Dust[];
  // 탈락했지만 아직 그리지 않은 쪽
  private fell: Pick<Out, "r" | "crashed">[] = [];
  private readonly trails: Trails;

  constructor(trails: Trails) {
    this.trails = trails;
    this.dusts = trails.paths.flatMap((_, id) => (["jump", "land"] as const).map((move) => (
      { id, move, x: 0, y: 0, step: -Infinity, since: -Infinity, raised: false, there: false }
    )));
  }

  // 굳은 판이 한 걸음 가 길을 민 뒤에 부른다. gone은 나간 사람의 자리 번호다.
  settle(round: Round, gone: number[]) {
    const { steps, paths } = this.trails;
    for (const r of round.runners) {
      if (fallen(r) && paths[r.id]!.length === steps) this.fell.push({ r, crashed: r.seat === null || !gone.includes(r.seat) });
    }
  }

  // 그리는 프레임마다 부른다. at은 화면의 걸음, now는 초다. fresh가 거짓이면 가렸다 돌아온 화면이라, 지금까지의 것을 다 지난 것으로 친다.
  // covers는 그 칸에 먼지를 가릴 만큼 높은 것이 서 있는지 답한다.
  look(at: number, now: number, fresh: boolean, covers: (cell: Spot) => boolean) {
    if (!fresh) {
      for (const out of this.outs) out.since = -Infinity;
      for (const dust of this.dusts) dust.since = -Infinity;
    }
    for (const each of this.fell) this.outs.push({ ...each, since: fresh ? now : -Infinity, up: this.trails.place(each.r.id, at).up });
    this.fell = [];
    const step = Math.floor(at);
    for (const dust of this.dusts) {
      // 두 걸음이 지난 먼지는 이미 걷혔다.
      const k = this.happens(dust, step) ? step : this.happens(dust, step - 1) ? step - 1 : 0;
      dust.there = k > 0;
      if (k === 0 || k === dust.step) continue;
      const { x, y } = this.trails.leg(dust.id, k).from;
      // 쿨타임 안의 것은 고쳐 그린 같은 뜀이다. 새 자리로 옮겨 돌던 장을 잇는다.
      dust.since = k < dust.step + JUMP_COOLDOWN_STEPS ? Math.min(dust.since, k) : fresh ? k : -Infinity;
      Object.assign(dust, { x, y, step: k, raised: covers({ x, y: y + 1 }) });
    }
  }

  private happens({ id, move }: Dust, step: number) {
    return step > 0 && (move === "jump" ? this.trails.rises(id, step) : this.trails.lands(id, step));
  }
}
