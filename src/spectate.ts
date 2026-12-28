// 구경. 탈락한 뒤와 지켜보는 동안 누구를 따라갈지를 굳은 판에서 정한다. 방과 화면을 모른다. 규칙은 기획서의 "구경"에 있다.
import type { Round, Runner } from "./round.ts";
import { fallen } from "./trails.ts";
import { SPECTATE_AFTER_SECONDS } from "./tuning.ts";

export class Spectator {
  // 따라가는 쪽(판의 차례)
  target: number;
  // 따라가던 쪽이 탈락한 자리에 멈춰 있던 시간
  private heldSeconds = 0;

  // first는 처음 따라갈 쪽이다.
  constructor(first: number) {
    this.target = first;
  }

  // 그리는 프레임마다 부른다. 판이 끝나면 곧바로 결과의 맨 위에 놓이는 쪽이다.
  look(round: Round, seconds: number) {
    if (round.ended) return this.follow(topOf(round));
    const followed = round.runners[this.target]!;
    if (!fallen(followed)) return;
    this.heldSeconds += seconds;
    if (this.heldSeconds < SPECTATE_AFTER_SECONDS) return;
    const owner = followed.crashedInto === null ? undefined : round.runners[followed.crashedInto];
    this.follow(owner && !fallen(owner) ? owner : leaderOf(round.runners.filter((r) => !fallen(r))));
  }

  // 판의 차례에서 다음(1)이나 앞(-1)의 살아 있는 쪽으로 바꾼다. 끝난 판에서는 결과가 뜰 때까지 보던 자리에 머문다.
  turn(round: Round, by: 1 | -1) {
    if (round.ended) return;
    const { runners } = round;
    for (let i = 1; i < runners.length; i++) {
      const next = runners[(this.target + by * i + runners.length) % runners.length]!;
      if (!fallen(next)) return this.follow(next);
    }
  }

  private follow(runner: Runner) {
    this.target = runner.id;
    this.heldSeconds = 0;
  }
}

// 점수가 가장 높은 쪽. 같으면 차례가 앞인 쪽이다.
const leaderOf = (runners: Runner[]) => runners.reduce((leader, r) => (r.score > leader.score ? r : leader));

// 끝난 판에서 결과의 맨 위에 놓이는 쪽
function topOf({ runners }: Round) {
  const best = Math.min(...runners.map((r) => r.rank!));
  return leaderOf(runners.filter((r) => r.rank === best));
}

// 받은 판에서 처음 따라갈 쪽(판의 차례). seat는 내 자리 번호, gone은 나간 사람의 자리 번호다. 나간 사람은 출발 전이면 아직 탈락해 있지 않다.
export function firstOf(round: Round, seat: number, gone: number[]) {
  if (round.ended) return topOf(round).id;
  const running = round.runners.filter((r) => !fallen(r) && (r.seat === null || !gone.includes(r.seat)));
  return (running.find((r) => r.seat === seat) ?? leaderOf(running)).id;
}
