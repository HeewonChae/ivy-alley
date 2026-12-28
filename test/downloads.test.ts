import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import test from "node:test";
import { Downloads, TOTAL_BYTES } from "../src/downloads.ts";

test("받을 양으로 적어 둔 수가 그림과 글꼴의 크기를 모두 더한 것과 같다", () => {
  const files = [...readdirSync("game/sprites").map((name: string) => `game/sprites/${name}`), "game/fonts/Pretendard-SemiBold.woff2"];
  assert.equal(TOTAL_BYTES, files.reduce((sum, file) => sum + statSync(file).size, 0));
});

// 이름마다 몇 번째 부름에 무엇을 주는지 정해 두고 fetch를 갈음한다. null이면 아무것도 주지 않는다.
type Step = { after: number; bytes: number } | null;
function serve(answers: Record<string, Step[][]>) {
  const asked: string[] = [];
  globalThis.fetch = (async (path: string, { signal }: { signal: AbortSignal }) => {
    asked.push(path);
    const steps = answers[path]!.shift()!;
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
      async pull(out) {
        const step = steps.shift();
        if (step === undefined) return out.close();
        await new Promise<void>((go, no) => {
          signal.addEventListener("abort", () => no(signal.reason));
          if (step) setTimeout(go, step.after);
        });
        out.enqueue(new Uint8Array(step!.bytes));
      },
    });
    return new Response(body);
  }) as typeof fetch;
  return asked;
}
const settle = async (t: any, seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) {
    t.mock.timers.tick(100);
    for (let k = 0; k < 50; k++) await Promise.resolve();
  }
};
const size = async (file: Blob) => file.size;

test("느려도 오고 있으면 끊지 않고, 받은 만큼 센다", async (t: any) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  serve({ slow: [Array.from({ length: 10 }, () => ({ after: 6000, bytes: 100 }))] });
  const files = new Downloads();
  const got = files.take("slow", size);
  await settle(t, 31);
  assert.equal(Math.round(files.part * TOTAL_BYTES), 500);
  await settle(t, 40);
  assert.equal(await got, 1000);
});

test("다른 것이 오고 있으면 조용한 것도 기다리고, 모두 조용하면 그만둔다", async (t: any) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  serve({ slow: [Array.from({ length: 5 }, () => ({ after: 5000, bytes: 100 }))], stuck: [[null]] });
  const files = new Downloads();
  const slow = files.take("slow", size);
  let failed = false;
  const stuck = files.take("stuck", size).catch(() => (failed = true));
  await settle(t, 26);
  assert.equal(await slow, 500);
  assert.equal(failed, false);
  await settle(t, 9);
  await stuck;
  assert.equal(failed, true);
});

test("다시 부르면 실패한 것만 다시 받고, 그만큼은 받은 양에서 뺀다", async (t: any) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const asked = serve({ whole: [[{ after: 10, bytes: 300 }]], cut: [[{ after: 10, bytes: 50 }, null], [{ after: 10, bytes: 200 }]] });
  const files = new Downloads();
  const both = () => Promise.all([files.take("whole", size), files.take("cut", size)]);
  const first = both().catch((error) => String(error));
  await settle(t, 10);
  assert.match((await first) as string, /cut/);
  assert.equal(Math.round(files.part * TOTAL_BYTES), 300);
  const second = both();
  await settle(t, 1);
  assert.deepEqual(await second, [300, 200]);
  assert.deepEqual(asked, ["whole", "cut", "cut"]);
});
