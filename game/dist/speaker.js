// 효과음을 튼다. 브라우저가 소리를 열어 주기 전의 것은 버린다.
const SOUNDS = ["count", "start", "turn", "jump", "land", "out", "hit", "fall", "win"];
const LOAD_SECONDS = 20;
const SAMPLE_RATE = 48000;
// 마우스와 키보드는 누를 때, 터치는 뗄 때 열린다. 읽어 주는 도구는 click만 보낸다.
const PRESSES = ["pointerdown", "touchend", "click", "keydown"];
async function load(sound) {
    const answer = await fetch(`sounds/${sound}.m4a`, { signal: AbortSignal.timeout(LOAD_SECONDS * 1000) });
    if (!answer.ok)
        throw new Error(`${answer.status}`);
    return new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await answer.arrayBuffer());
}
export class Speaker {
    on = true;
    loaded = new Map();
    // 첫 누름에 만든다.
    volume = null;
    constructor() {
        if (!("AudioContext" in window))
            return;
        for (const sound of SOUNDS) {
            load(sound).then((buffer) => this.loaded.set(sound, buffer), (error) => console.warn(`소리를 받지 못했다: ${sound}, ${error}`));
        }
        for (const name of PRESSES)
            window.addEventListener(name, () => this.open(), { capture: true });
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
        source.connect(this.volume);
        source.start();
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
