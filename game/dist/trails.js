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
    constructor(round, me) {
        this.me = me;
        this.paths = round.runners.map(({ x, y }) => [{ x, y, air: false }]);
        this.drawn = this.paths.map((_, id) => this.leg(id, 0));
        this.shifts = this.paths.map(() => ({ x: 0, y: 0, since: 0 }));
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
    extend(round) {
        for (const r of round.runners)
            if (!fallen(r))
                this.paths[r.id].push({ x: r.x, y: r.y, air: r.inAir });
    }
    // 길을 다시 이은 뒤에 부른다. 이미 그린 데까지의 자리가 달라졌으면 한 걸음에 걸쳐 옮긴다. at은 화면의 걸음(실수)이다.
    correct(at, jumped) {
        const step = Math.floor(at);
        const until = Math.min(at, this.drawnStep + 1);
        this.shifts.forEach((shift, id) => {
            const { from, to } = this.drawn[id];
            const now = this.spot(id, until);
            const x = between(from.x, to.x, until - this.drawnStep) - now.x;
            const y = between(from.y, to.y, until - this.drawnStep) - now.y;
            this.drawn[id] = this.leg(id, step);
            if (jumped)
                shift.x = shift.y = 0;
            else if (x !== 0 || y !== 0) {
                const left = this.shiftLeft(id, at);
                Object.assign(shift, { x: shift.x * left + x, y: shift.y * left + y, since: at });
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
    // 그릴 자리(칸)
    place(id, at) {
        const { x, y } = this.spot(id, at);
        const left = this.shiftLeft(id, at);
        return { x: x + this.shifts[id].x * left, y: y + this.shifts[id].y * left };
    }
    spot(id, at) {
        const step = Math.floor(at);
        const { from, to } = this.leg(id, step);
        return { x: between(from.x, to.x, at - step), y: between(from.y, to.y, at - step) };
    }
    shiftLeft(id, at) {
        return Math.min(Math.max(1 - (at - this.shifts[id].since), 0), 1);
    }
}
