// 소리를 트는 때. 화면에 보이는 것은 화면의 걸음에서, 탈락과 1등은 굳은 판에서 고른다(멀티플레이 설계 4.3).
import type { News } from "./news.ts";
import type { Play } from "./path.ts";
import { JUMP_COOLDOWN_STEPS } from "./round.ts";
import type { Sound } from "./speaker.ts";
import type { Trails } from "./trails.ts";
import { AWAY_SECONDS, CELLS_PER_SECOND } from "./tuning.ts";

// 남의 뜀은 지난 뒤에 알 수도 있어 이만큼 되돌아본다.
const LATE_JUMP_STEPS = 3;
// 음악의 한 박
const BEAT_STEPS = 3;
// 달리기 시작하고 출발 소리가 나는 걸음
const START_STEP = 1;

// 화면의 걸음에서 음악의 첫 박을 둘 걸음까지 남은 초. 왕복은 출발에 가까울수록 잘 재어져 있어, 출발의 한 박 앞보다 일찍 두지 않는다.
export function secondsToBeat(step: number) {
  const beats = Math.max(Math.ceil((step - START_STEP) / BEAT_STEPS), -1);
  return (START_STEP + beats * BEAT_STEPS - step) / CELLS_PER_SECOND;
}

// 한동안 그리지 못했다 돌아온 뒤 잠깐 소리를 내지 않는다. 판이 바뀌어도 이어지게 방에 하나 둔다. 때는 초다.
export class Quiet {
  // 돌아온 뒤 첫 박자가 닿기 전에는 Infinity다.
  private until = 0;

  begin() {
    this.until = Infinity;
  }

  // 박자가 닿을 때마다 부른다.
  tick(now: number) {
    if (this.until === Infinity) this.until = now + AWAY_SECONDS;
  }

  over(now: number) {
    return now >= this.until;
  }
}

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

  constructor(trails: Trails, news: News, play: (sound: Sound) => void) {
    this.trails = trails;
    this.news = news;
    this.play = play;
  }

  // 그리는 프레임마다 부른다. countdown은 출발까지 남은 초다.
  look({ ahead, aheadSteps, me }: Play, at: number, countdown: number, target: number) {
    const { trails, news, play } = this;
    const step = Math.floor(at);
    if (aheadSteps === 0 && countdown !== this.counted) {
      this.counted = countdown;
      play("count");
    }
    if (step > 0 && !this.started) {
      this.started = true;
      play("start");
    }
    const turns = me ? trails.turns(ahead.runners[me.id]!, step) : 0;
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
    for (let k = Math.max(step - LATE_JUMP_STEPS, 1); k <= step; k++) {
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
    for (const sound of news.sounds) play(sound);
    news.sounds.clear();
  }
}
