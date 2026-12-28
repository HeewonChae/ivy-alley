// 게임이 쓰는 파일을 받는다. 느려도 오고 있으면 기다리고, 아무것도 오지 않으면 그만둔다.
const STALL_SECONDS = 8;
const CHECK_SECONDS = 0.5;
// game/sprites/의 파일 모두와 글꼴의 크기(바이트). 파일이 바뀌면 test/downloads.test.ts가 알린다.
export const TOTAL_BYTES = 1206813;
// 지금까지 닿은 바이트. 여럿을 함께 받으면 뒤의 것은 제 차례까지 조용하다. 그래서 어느 것이든 오고 있으면 끊긴 것으로 치지 않는다.
let arrived = 0;
export async function receive(path, heard = () => { }) {
    const stop = new AbortController();
    let before = arrived;
    let silent = 0;
    const watch = setInterval(() => {
        silent = arrived === before ? silent + CHECK_SECONDS : 0;
        before = arrived;
        if (silent >= STALL_SECONDS)
            stop.abort(new Error(`${STALL_SECONDS}초 동안 아무것도 오지 않았다`));
    }, CHECK_SECONDS * 1000);
    try {
        const answer = await fetch(path, { signal: stop.signal });
        if (!answer.ok)
            throw new Error(`${answer.status}`);
        const reader = answer.body.getReader();
        const parts = [];
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                return new Blob(parts);
            arrived += value.length;
            heard(value.length);
            parts.push(value);
        }
    }
    finally {
        clearInterval(watch);
    }
}
// 여는 화면이 기다리는 파일
export class Downloads {
    jobs = new Map();
    bytes = 0;
    // 받은 만큼(0~1)
    get part() {
        return this.bytes / TOTAL_BYTES;
    }
    // 받아서 use에 넘긴다. 다시 부르면 실패한 것만 다시 받는다.
    take(path, use) {
        const going = this.jobs.get(path);
        if (going)
            return going;
        let got = 0;
        const job = receive(path, (bytes) => {
            got += bytes;
            this.bytes += bytes;
        }).then(use).catch((error) => {
            this.bytes -= got;
            this.jobs.delete(path);
            throw new Error(`${path}: ${error}`);
        });
        this.jobs.set(path, job);
        return job;
    }
}
