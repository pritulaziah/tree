import { test, expect, vi } from "vitest";
import { Controller } from "../src/controller";
import { defaults } from "../src/maple";
import { sample } from "../src/gpu/steering";
import { Vector3 } from "../src/model";

vi.mock("../src/gpu/steering", () => ({ sample: vi.fn() }));

// Hold GPU readback open so each command runs at a known point in the tick.
function pending(step = false) {
  let done!: () => void;
  vi.mocked(sample).mockImplementationOnce(async (_, tree) => {
    await new Promise<void>((resolve) => (done = resolve));
    return {
      runId: tree.runId,
      tick: tree.tick,
      revision: tree.revision,
      buds: [{ id: 1, axis: Vector3.Up(), exposure: 1, demand: 1 }],
      income: [0],
      display: null,
    } as any;
  });

  const controller = new Controller({} as any, defaults);
  if (step) {
    controller.state.tree.buds[0].credit = 1;
    controller.send({ type: "Pause" });
    controller.send({ type: "Step" });
  } else {
    controller.frame(0);
    controller.frame(110);
  }

  return {
    controller,
    finish: async () => {
      done();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

test("resume keeps a stepped shoot fully extended until the next commit", async () => {
  const { controller, finish } = pending(true);
  await finish();

  expect(controller.state.status).toBe("Paused");
  expect(controller.state.tree.segments[1].birthTick).toBe(1);
  controller.send({ type: "Speed", value: 0.1 });
  controller.send({ type: "Resume" });
  controller.frame(0);

  expect(controller.state.fraction).toBe(1);
  controller.frame(500);

  expect(controller.state.fraction).toBe(1);
});

test("a pending readback cannot rewind the displayed revision", async () => {
  const { controller, finish } = pending();
  controller.frame(120);
  const waiting = controller.state.fraction;
  await finish();

  expect(waiting).toBe(1);
  expect(controller.state.fraction).toBeCloseTo(0.2);
});

test("pause waits for commit", async () => {
  const { controller, finish } = pending();
  controller.send({ type: "Pause" });

  expect(controller.state.status).not.toBe("Paused");
  await finish();

  expect(controller.state.status).toBe("Paused");
  expect(controller.state.tree.tick).toBe(1);
});

test("reset rejects late results", async () => {
  const { controller, finish } = pending();
  controller.send({ type: "Reset" });
  await finish();

  expect(controller.state.tree.tick).toBe(0);
});

test("hidden time does not accumulate", () => {
  const controller = new Controller({} as any, defaults);
  controller.frame(0);
  controller.suspend();
  controller.frame(90000);

  expect(controller.state.tree.tick).toBe(0);
});

test("cancel stops at boundary", async () => {
  const { controller, finish } = pending();
  controller.send({ type: "Advance", value: 20 });
  controller.send({ type: "Cancel" });
  await finish();

  expect(controller.state.tree.tick).toBe(1);
  expect(controller.state.status).toBe("Paused");
});
