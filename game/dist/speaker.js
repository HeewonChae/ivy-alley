// 효과음을 튼다. 브라우저가 소리를 열어 주기 전의 것은 버린다.
import { receive } from "./downloads.js";
import { TURN_RATE_APART, TURN_RATE_SPREAD, TURN_VOLUME_SPREAD_DB } from "./tuning.js";
const SOUNDS = ["count", "start", "turn", "jump", "land", "out", "hit", "fall", "win"];
const SAMPLE_RATE = 48000;
// 마우스와 키보드는 누를 때, 터치는 뗄 때 열린다. 읽어 주는 도구는 click만 보낸다.
const PRESSES = ["pointerdown", "touchend", "click", "keydown"];
const within = (spread) => (Math.random() * 2 - 1) * spread;
async function load(sound) {
    const file = await receive(`sounds/${sound}.m4a`);
    return new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await file.arrayBuffer());
}
export class Speaker {
    on = true;
    loaded = new Map();
    // 첫 누름에 만든다.
    volume = null;
    // 바로 앞에 튼 꺾기의 빠르기
    turnRate = 0;
    constructor() {
        if (!("AudioContext" in window))
            return;
        for (const name of PRESSES)
            window.addEventListener(name, () => this.open(), { capture: true });
    }
    // 게임은 이것을 기다리지 않는다. 다시 부르면 아직 없는 것만 받는다.
    load() {
        if (!("AudioContext" in window))
            return;
        for (const sound of SOUNDS) {
            if (this.loaded.has(sound))
                continue;
            load(sound).then((buffer) => this.loaded.set(sound, buffer), (error) => console.warn(`소리를 받지 못했다: ${sound}, ${error}`));
        }
    }
    toggle() {
        this.on = !this.on;
        if (this.volume)
            this.volume.gain.value = Number(this.on);
    }
    play(sound) {
        const buffer = this.loaded.get(sound);
        if (!buffer || this.volume?.context.state !== "running")
            return;
        const source = new AudioBufferSourceNode(this.volume.context, { buffer });
        if (sound === "turn")
            this.vary(source).connect(this.volume);
        else
            source.connect(this.volume);
        source.start();
    }
    vary(source) {
        const before = this.turnRate;
        do
            this.turnRate = 1 + within(TURN_RATE_SPREAD);
        while (Math.abs(this.turnRate - before) < TURN_RATE_APART);
        source.playbackRate.value = this.turnRate;
        return source.connect(new GainNode(source.context, { gain: 10 ** (within(TURN_VOLUME_SPREAD_DB) / 20) }));
    }
    // 전화나 다른 앱에 끊긴 뒤에도 다음 누름에 다시 연다.
    open() {
        if (!this.volume) {
            const context = new AudioContext();
            this.volume = new GainNode(context, { gain: Number(this.on) });
            this.volume.connect(context.destination);
        }
        const context = this.volume.context;
        // 아직 열 수 없으면 거절하는 브라우저가 있다. 다음 누름에 다시 한다.
        if (context.state !== "running")
            context.resume().catch(() => { });
    }
}
