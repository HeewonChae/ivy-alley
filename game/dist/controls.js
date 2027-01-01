import { JUMP_PRESS_SECONDS, SWIPE_PX } from "./tuning.js";
const KEYS = {
    ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3, Space: "jump",
};
// signal이 멈출 때까지 듣는다. ask는 받았으면 참을 돌려준다. 돌려받은 함수를 부르면 지금 누르고 있는 손가락(번호를 주면 그 손가락)은 뗐다 다시 누를 때까지 받지 않는다.
export function listen(jumpButton, ask, signal) {
    window.addEventListener("keydown", (e) => {
        const move = KEYS[e.code];
        if (move === undefined || e.metaKey || e.ctrlKey || e.altKey)
            return;
        e.preventDefault();
        if (!e.repeat)
            ask(move);
    }, { signal });
    // 버튼 위에서 시작한 밀기는 꺾기다. 그래서 넘기는 밀지 않은 것을 안 뒤에 하고, 넘은 손가락의 밀기는 받지 않는다.
    const from = new Map();
    const jump = (id) => {
        const press = from.get(id);
        if (press?.jumpTimer === undefined)
            return;
        clearTimeout(press.jumpTimer);
        delete press.jumpTimer;
        if (ask("jump"))
            from.delete(id);
    };
    window.addEventListener("pointerdown", (e) => {
        const press = { x: e.clientX, y: e.clientY };
        const onButton = jumpButton.contains(e.target);
        from.set(e.pointerId, onButton ? { ...press, jumpTimer: setTimeout(() => jump(e.pointerId), JUMP_PRESS_SECONDS * 1000) } : press);
    }, { signal });
    window.addEventListener("pointermove", (e) => {
        const start = from.get(e.pointerId);
        if (!start || e.buttons === 0)
            return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX)
            return;
        clearTimeout(start.jumpTimer);
        // 다른 손가락이 먼저 누른 담 넘기가 있으면 누른 차례대로 넘기부터 한다.
        for (const id of from.keys())
            if (id !== e.pointerId)
                jump(id);
        from.set(e.pointerId, { x: e.clientX, y: e.clientY });
        ask(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    }, { signal });
    window.addEventListener("pointerup", (e) => {
        jump(e.pointerId);
        from.delete(e.pointerId);
    }, { signal });
    window.addEventListener("pointercancel", (e) => {
        clearTimeout(from.get(e.pointerId)?.jumpTimer);
        from.delete(e.pointerId);
    }, { signal });
    return (id) => {
        if (id === undefined)
            from.clear();
        else
            from.delete(id);
    };
}
