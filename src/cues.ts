// 소리를 트는 때. 화면에 보이는 것은 화면의 걸음에서, 탈락과 1등은 굳은 판에서 고른다(멀티플레이 설계 4.3).
import type { News } from "./news.ts";
import type { Play } from "./path.ts";
import { JUMP_COOLDOWN_STEPS } from "./round.ts";
import type { Sound } from "./speaker.ts";
import type { Trails } from "./trails.ts";
import { AWAY_SECONDS, CELLS_PER_SECOND } from "./tuning.ts";

// 가렸다 돌아왔을 때 이보다 많은 걸음이 지난 사건의 소리는 버린다.
const LATE_STEPS = Math.floor(AWAY_SECONDS * CELLS_PER_SECOND);

// 한 판의 것. 판이 열릴 때마다 새로 만든다.
export class Cues {
  private readonly trails: Trails;
  private readonly news: News;
  private readonly play: (sound: Sound) => void;
  // 마지막으로 센 "출발"의 숫자
  private counted = 0;
  private started = false;
  // 소리를 낸 꺾기의 수
  private turns = 0;
  // 화면이 따라가는 쪽과, 그쪽이 마지막으로 뜨고 내려앉은 걸음
  private target = -1;
  private rose = -Infinity;
  private landed = -Infinity;
  // 가렸다 돌아온 때의 굳은 걸음. 다음 걸음이 닿을 때까지 있다.
  private returnedAt: number | null = null;

  constructor(trails: Trails, news: News, play: (sound: Sound) => void) {
    this.trails = trails;
    this.news = news;
    this.play = play;
  }

  // 그리는 프레임마다 부른다. countdown은 출발까지 남은 초고, away면 한동안 그리지 못해 그동안의 소리를 버린다.
  look({ firm, ahead, aheadSteps, me }: Play, at: number, countdown: number, target: number, away: boolean) {
    const { trails, news } = this;
    const step = Math.floor(at);
    const play = away ? () => {} : this.play;
    if (away) this.returnedAt = firm.steps;
    const late = this.returnedAt === null ? Infinity : LATE_STEPS;
    if (aheadSteps === 0 && countdown !== this.counted) {
      this.counted = countdown;
      play("count");
    }
    if (step > 0 && !this.started) {
      this.started = true;
      if (step <= late) play("start");
    }
    const turns = trails.turns(ahead.runners[me.id]!, step);
    if (turns > this.turns) {
      this.turns = turns;
      play("turn");
    }
    // 옮기기 전에 뜨고 내려앉은 것은 내지 않는다.
    const moved = target !== this.target;
    if (moved) {
      this.target = target;
      this.rose = this.landed = -Infinity;
    }
    for (let k = Math.max(step - LATE_STEPS, 1); k <= step; k++) {
      // 쿨타임 안의 뜀은 고쳐 그린 같은 뜀이다.
      if (trails.rises(target, k) && k >= this.rose + JUMP_COOLDOWN_STEPS) {
        this.rose = k;
        if (!moved) play("jump");
      }
      if (trails.lands(target, k) && k >= this.landed + JUMP_COOLDOWN_STEPS) {
        this.landed = k;
        if (!moved) play("land");
      }
    }
    for (const [sound, since] of news.sounds) if (since >= firm.steps - late) play(sound);
    news.sounds.clear();
    if (this.returnedAt !== null && firm.steps > this.returnedAt) this.returnedAt = null;
  }
}
