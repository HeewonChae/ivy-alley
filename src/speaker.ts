// 효과음과 배경음악을 튼다. 브라우저가 소리를 열어 주기 전의 효과음은 버린다.
import { receive } from "./downloads.ts";
import { MUSIC_DOWN_SECONDS, MUSIC_LOW_DB, MUSIC_UP_SECONDS, RATE_APART, RATE_SPREAD, VOLUME_SPREAD_DB } from "./tuning.ts";

const SOUNDS = ["count", "start", "turn", "jump", "land", "out", "hit", "fall", "win", "wall-1", "wall-2"] as const;
export type Sound = (typeof SOUNDS)[number];
// 자주 나서 틀 때마다 조금씩 바꾸는 소리와 그 무리
const VARIED: Partial<Record<Sound, "turn" | "wall">> = { turn: "turn", "wall-1": "wall", "wall-2": "wall" };
const MUSIC = "music";
// 파일에서 되풀이할 구간(초). 앞 끝이 첫 박이다.
const MUSIC_LOOP = { from: 0.25, to: 64.25 };

const SAMPLE_RATE = 48000;
// 마우스와 키보드는 누를 때, 터치는 뗄 때 열린다. 읽어 주는 도구는 click만 보낸다.
const PRESSES = ["pointerdown", "touchend", "click", "keydown"];

const within = (spread: number) => (Math.random() * 2 - 1) * spread;

async function load(name: Sound | typeof MUSIC) {
  const file = await receive(`sounds/${name}.m4a`);
  return new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await file.arrayBuffer());
}

export class Speaker {
  on = true;
  private readonly loaded = new Map<Sound | typeof MUSIC, AudioBuffer>();
  // 첫 누름에 만든다.
  private volume: GainNode | null = null;
  // 음악만의 크기. volume 앞에 있다.
  private musicVolume: GainNode | null = null;
  private music: AudioBufferSourceNode | null = null;
  // 울리고 있는 효과음
  private readonly playing = new Set<AudioBufferSourceNode>();
  private low = false;
  // 무리마다 바로 앞에 튼 빠르기
  private readonly rates = { turn: 0, wall: 0 };

  constructor() {
    if (!("AudioContext" in window)) return;
    for (const name of PRESSES) window.addEventListener(name, () => this.open(), { capture: true });
    document.addEventListener("visibilitychange", () => {
      const context = this.volume?.context as AudioContext | undefined;
      (document.hidden ? context?.suspend() : context?.resume())?.catch(() => {});
    });
  }

  // 게임은 이것을 기다리지 않는다. 다시 부르면 아직 없는 것만 받는다.
  load() {
    for (const sound of SOUNDS) this.take(sound);
  }

  // 1MB라 그림과 글꼴을 다 받은 뒤에 부른다.
  loadMusic() {
    this.take(MUSIC);
  }

  private take(name: Sound | typeof MUSIC) {
    if (!("AudioContext" in window) || this.loaded.has(name)) return;
    load(name).then((buffer) => this.loaded.set(name, buffer), (error) => console.warn(`소리를 받지 못했다: ${name}, ${error}`));
  }

  toggle() {
    this.on = !this.on;
    if (this.volume) this.volume.gain.value = Number(this.on);
  }

  play(sound: Sound) {
    const buffer = this.loaded.get(sound);
    if (!buffer || this.volume?.context.state !== "running") return;
    const source = new AudioBufferSourceNode(this.volume.context, { buffer });
    const kind = VARIED[sound];
    if (kind) this.vary(source, kind).connect(this.volume);
    else source.connect(this.volume);
    this.playing.add(source);
    source.onended = () => this.playing.delete(source);
    source.start();
  }

  // 첫 박이 at(performance.now()의 때)에 오게 튼다. 이미 틀었거나 아직 틀 수 없으면 그대로다.
  startMusic(at: number) {
    const buffer = this.loaded.get(MUSIC);
    const context = this.musicVolume?.context;
    if (this.music || !buffer || context?.state !== "running") return;
    this.music = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: MUSIC_LOOP.from, loopEnd: MUSIC_LOOP.to });
    this.music.connect(this.musicVolume!);
    this.music.start(context.currentTime + Math.max(at - performance.now(), 0) / 1000, MUSIC_LOOP.from);
  }

  // 음악과 울리던 효과음을 멈춘다.
  stop() {
    for (const source of this.playing) source.stop();
    this.music?.stop();
    this.music = null;
    this.lowerMusic(false);
  }

  lowerMusic(low: boolean) {
    if (low === this.low) return;
    this.low = low;
    this.musicVolume?.gain.setTargetAtTime(this.musicGain, this.musicVolume.context.currentTime, low ? MUSIC_DOWN_SECONDS : MUSIC_UP_SECONDS);
  }

  private get musicGain() {
    return this.low ? 10 ** (MUSIC_LOW_DB / 20) : 1;
  }

  private vary(source: AudioBufferSourceNode, kind: "turn" | "wall") {
    const before = this.rates[kind];
    do this.rates[kind] = 1 + within(RATE_SPREAD);
    while (Math.abs(this.rates[kind] - before) < RATE_APART);
    source.playbackRate.value = this.rates[kind];
    return source.connect(new GainNode(source.context, { gain: 10 ** (within(VOLUME_SPREAD_DB) / 20) }));
  }

  // 전화나 다른 앱에 끊긴 뒤에도 다음 누름에 다시 연다.
  private open() {
    if (!this.volume) {
      const context = new AudioContext();
      this.volume = new GainNode(context, { gain: Number(this.on) });
      this.volume.connect(context.destination);
      this.musicVolume = new GainNode(context, { gain: this.musicGain });
      this.musicVolume.connect(this.volume);
    }
    const context = this.volume.context as AudioContext;
    // 아직 열 수 없으면 거절하는 브라우저가 있다. 다음 누름에 다시 한다.
    if (context.state !== "running") context.resume().catch(() => {});
  }
}
