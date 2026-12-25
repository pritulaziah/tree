import { test, expect, vi } from "vitest";
import { Controller } from "../src/controller";
import { defaults } from "../src/maple";
import { sample } from "../src/gpu/steering";
import { V } from "../src/model";
vi.mock("../src/gpu/steering", () => ({ sample: vi.fn() }));
function pending(step = false) {
  let done!: () => void;
  vi.mocked(sample).mockImplementationOnce(async (_, t) => {
    await new Promise<void>((res) => (done = res));
    return {
      runId: t.runId,
      tick: t.tick,
      revision: t.revision,
      buds: [{ id: 1, axis: V.Up(), exposure: 1, demand: 1 }],
      income: [0],
      display: null,
    } as any;
  });
  const c = new Controller({} as any, defaults);
  if (step) {
    c.state.tree.buds[0].credit = 1;
    c.send({ type: "Pause" });
    c.send({ type: "Step" });
  } else {
    c.frame(0);
    c.frame(110);
  }
  return {
    c,
    finish: async () => {
      done();
      await new Promise((r) => setTimeout(r, 0));
    },
  };
}
test("resume keeps a stepped shoot fully extended until the next commit", async () => {
  const { c, finish } = pending(true);
  await finish();
  expect(c.state.status).toBe("Paused");
  expect(c.state.tree.segments[1].birthTick).toBe(1);
  c.send({ type: "Speed", value: 0.1 });
  c.send({ type: "Resume" });
  c.frame(0);
  expect(c.state.fraction).toBe(1);
  c.frame(500);
  expect(c.state.fraction).toBe(1);
});
test("a pending readback cannot rewind the displayed revision", async () => {
  const { c, finish } = pending();
  c.frame(120);
  const waiting = c.state.fraction;
  await finish();
  expect(waiting).toBe(1);
  expect(c.state.fraction).toBeCloseTo(0.2);
});
test("pauseWaitsForCommit", async () => {
  const { c, finish } = pending();
  c.send({ type: "Pause" });
  expect(c.state.status).not.toBe("Paused");
  await finish();
  expect(c.state.status).toBe("Paused");
  expect(c.state.tree.tick).toBe(1);
});
test("resetRejectsLateResults", async () => {
  const { c, finish } = pending();
  c.send({ type: "Reset" });
  await finish();
  expect(c.state.tree.tick).toBe(0);
});
test("hiddenTimeDoesNotAccumulate", () => {
  const c = new Controller({} as any, defaults);
  c.frame(0);
  c.suspend();
  c.frame(90000);
  expect(c.state.tree.tick).toBe(0);
});
test("cancelStopsAtBoundary", async () => {
  const { c, finish } = pending();
  c.send({ type: "Advance", value: 20 });
  c.send({ type: "Cancel" });
  await finish();
  expect(c.state.tree.tick).toBe(1);
  expect(c.state.status).toBe("Paused");
});
