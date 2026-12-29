// 지나온 길과 화면의 자리. 굳은 판이 간 길 뒤에 앞선 판의 길을 이어 두고, 길이 고쳐지면 새 자리로 옮겨 가게 한다.
import { ahead } from "./round.js";
export const fallen = (r) => r.rank !== null && r.rank > 1;
const between = (from, to, progress) => from + (to - from) * progress;
export class Trails {
    // 판의 차례마다, k번째가 걸음 k에 들어선 칸이다.
    paths;
    // 굳은 판이 민 걸음의 수. 길에서 이 걸음까지는 바뀌지 않는다.
    steps = 0;
    // 남을 고쳐 그린 수
    corrections = 0;
    me;
    // 마지막으로 그린 걸음과 그때의 길
    drawnStep = 0;
    drawn;
    // 고쳐지기 전의 자리가 새 자리에서 떨어진 만큼(칸)과 고친 때(걸음)
    shifts;
    // 지켜보는 판이면 me가 null이다.
    constructor(round, me) {
        this.me = me;
        this.paths = round.runners.map(({ x, y }) => [{ x, y, air: false }]);
        this.drawn = this.paths.map((_, id) => this.leg(id, 0));
        this.shifts = this.paths.map(() => ({ x: 0, y: 0, up: 0, since: 0 }));
    }
    // 굳은 판이 한 걸음 갔다.
    settle(round) {
        this.forget();
        this.steps++;
        this.extend(round);
    }
    // 앞선 판의 길을 버린다.
    forget() {
        for (const path of this.paths)
            path.length = Math.min(path.length, this.steps + 1);
    }
    // 떠 있는 채로 1등이 되면 그 칸에 내려놓는다.
    extend(round) {
        for (const r of round.runners)
            if (!fallen(r))
                this.paths[r.id].push({ x: r.x, y: r.y, air: r.inAir && r.rank === null });
    }
    // 길을 다시 이은 뒤에 부른다. 이미 그린 데까지의 자리가 달라졌으면 한 걸음에 걸쳐 옮긴다. at은 화면의 걸음(실수)이다.
    correct(at, jumped) {
        const step = Math.floor(at);
        const until = Math.min(at, this.drawnStep + 1);
        this.shifts.forEach((shift, id) => {
            const before = this.along(this.drawn[id], until - this.drawnStep);
            const now = this.along(this.leg(id, Math.floor(until)), until - Math.floor(until));
            const x = before.x - now.x;
            const y = before.y - now.y;
            const up = before.up - now.up;
            this.drawn[id] = this.leg(id, step);
            if (jumped)
                shift.x = shift.y = shift.up = 0;
            else if (x !== 0 || y !== 0 || up !== 0) {
                const left = this.shiftLeft(id, at);
                Object.assign(shift, { x: shift.x * left + x, y: shift.y * left + y, up: shift.up * left + up, since: at });
                if (id !== this.me)
                    this.corrections++;
            }
        });
        this.drawnStep = step;
    }
    leg(id, step) {
        const path = this.paths[id];
        const last = path.length - 1;
        return { from: path[Math.max(Math.min(step - 1, last), 0)], to: path[Math.min(step, last)] };
    }
    place(id, at) {
        const step = Math.floor(at);
        const place = this.along(this.leg(id, step), at - step);
        const shift = this.shifts[id];
        const left = this.shiftLeft(id, at);
        place.x += shift.x * left;
        place.y += shift.y * left;
        place.up = Math.min(Math.max(place.up + shift.up * left, 0), 1);
        return place;
    }
    // 걸음 step의 시작에 땅에서 뜬다.
    rises(id, step) {
        const { from, to } = this.leg(id, step);
        return !from.air && to.air;
    }
    // 걸음 step의 시작에 발이 땅에 닿는다.
    lands(id, step) {
        const { from, to } = this.leg(id, step - 1);
        return from.air && !to.air;
    }
    // 걸음 step의 시작에 땅을 딛고 떠난다. 뛰는 걸음은 그렇고, 떠 있는 동안과 내려앉는 걸음과 멈춘 뒤에는 아니다.
    treads(id, step) {
        const { from, to } = this.leg(id, step);
        return from !== to && !from.air && !this.lands(id, step);
    }
    // 걸음 step까지 꺾은 수. 막힌 칸으로 꺾은 것도 세고, 출발할 쪽을 고른 것은 세지 않는다.
    turns(r, step) {
        const path = this.paths[r.id];
        const x = (i) => (path[i] ?? ahead(r, r.dir)).x;
        const last = Math.min(step, path.length - Number(!fallen(r)));
        let turns = 0;
        for (let i = 2; i <= last; i++)
            if (x(i) - x(i - 1) !== x(i - 1) - x(i - 2))
                turns++;
        return turns;
    }
    // 길의 끝에 다 와 멈춰 있다.
    rests(id, at) {
        const { from, to } = this.leg(id, Math.floor(at));
        return from === to && this.shiftLeft(id, at) === 0;
    }
    // 뜨는 걸음의 앞쪽에서 빠르게 오르고 내려앉는 걸음의 뒤쪽에서 빠르게 내린다.
    along({ from, to }, progress) {
        const air = (from.air ? 1 - progress : 0) + (to.air ? progress : 0);
        return { x: between(from.x, to.x, progress), y: between(from.y, to.y, progress), up: air * (2 - air) };
    }
    shiftLeft(id, at) {
        return Math.min(Math.max(1 - (at - this.shifts[id].since), 0), 1);
    }
}
