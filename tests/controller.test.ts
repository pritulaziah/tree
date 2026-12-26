import { test, expect, vi } from "vitest";
import { Controller } from "../src/controller";
import { defaults } from "../src/settings";
import { PLAYBACK_TICK_MS } from "../src/time";
import { sample } from "../src/gpu/steering";
import { living, Vector3 } from "../src/model";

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
      buds: [
        { id: 1, axis: Vector3.Up(), exposure: 1, transmission: 1, demand: 1 },
      ],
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
    controller.frame(PLAYBACK_TICK_MS * 1.1);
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
  controller.send({ type: "Speed", value: 0.5 });
  controller.send({ type: "Resume" });
  controller.frame(0);

  expect(controller.state.fraction).toBe(1);
  controller.frame(PLAYBACK_TICK_MS * 1.25);

  expect(controller.state.fraction).toBe(1);
});

test("a pending readback cannot rewind the displayed revision", async () => {
  const { controller, finish } = pending();
  controller.frame(PLAYBACK_TICK_MS * 1.2);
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

test.each([
  [0.5, 30000],
  [1, 15000],
  [2, 7500],
  [4, 3750],
])("a year at %s× takes %s ms", async (speed, duration) => {
  const controller = new Controller({} as any, defaults);
  controller.send({ type: "Speed", value: speed });
  controller.frame(0);
  for (let tick = 1; tick <= 75; tick++) {
    vi.mocked(sample).mockImplementationOnce(
      async (_, tree) =>
        ({
          runId: tree.runId,
          tick: tree.tick,
          revision: tree.revision,
          buds: tree.buds.filter(living).map((bud) => ({
            id: bud.id,
            axis: Vector3.Up(),
            exposure: 1,
            transmission: 1,
            demand: 1,
          })),
          income: tree.segments.map(() => 0),
          display: null,
        }) as any,
    );
    await new Promise<void>((resolve) => {
      const unsubscribe = controller.subscribe(() => {
        unsubscribe();
        resolve();
      });
      controller.frame((duration * tick) / 75);
    });
    expect(controller.state.error).toBe("");
    expect(controller.state.tree.tick).toBe(tick);
    expect(controller.state.season).toBeCloseTo((tick % 75) / 75);
  }
});

test("preview keeps elapsed fractions and biological time intact", () => {
  const controller = new Controller({} as any, defaults);
  controller.frame(0);
  controller.frame(100);
  controller.send({ type: "Speed", value: 2 });
  controller.frame(125);
  expect(controller.state.season).toBeCloseTo(0.01);
  controller.send({ type: "Pause" });
  const history = controller.history.length;
  const { tree } = controller.state;
  controller.previewSeason(0.9);
  controller.frame(9000);
  expect(controller.state.season).toBe(0.9);
  expect(controller.history).toHaveLength(history);
  expect(controller.state.tree).toBe(tree);
  expect(controller.state.tree.tick).toBe(0);
  controller.send({ type: "Resume" });
  controller.frame(10000);
  expect(controller.state.season).toBeCloseTo(0.01);
  controller.previewSeason(0.6);
  expect(controller.state.season).toBeCloseTo(0.01);
  controller.send({ type: "Speed", value: 100 });
  expect(controller.state.settings.speed).toBe(2);
});

test.each([
  { seed: -1 },
  { seed: 1.5 },
  { seed: 4294967296 },
  { rate: -1 },
  { rate: 3.01 },
  { angle: 9 },
  { angle: 86 },
  { length: 0 },
  { length: 0.401 },
  { dominance: 2 },
  { light: Infinity },
  { up: -1 },
  { radius: 2.1 },
  { kill: 0 },
  { kill: 0.2, radius: 0.2 },
  { density: -1 },
  { density: 3.1 },
  { intensity: NaN },
  { absorption: 2.01 },
  { bark: 2 },
  { translucency: -0.01 },
  { translucency: 1.1 },
  { speed: 1.5 },
])("invalid settings are rejected atomically %o", (values) => {
  const c = new Controller({} as any, defaults);
  const previous = c.state.settings;
  c.send({ type: "Edit", values: { shade: false, ...values } });
  expect(c.state.settings).toBe(previous);
  expect(c.history).toEqual([]);
  expect(() => new Controller({} as any, { ...defaults, ...values })).toThrow(
    RangeError,
  );
});

test.each([0, 4294967295])(
  "unsigned seed %i and limit values survive reset",
  (seed) => {
    const c = new Controller({} as any, defaults);
    c.send({
      type: "Edit",
      values: {
        seed,
        rate: 0,
        angle: 85,
        length: 0.03,
        radius: 0.02,
        kill: 0.01,
        density: 3,
        intensity: 2,
      },
    });
    c.send({ type: "Reset" });
    expect(c.state.tree.seed).toBe(seed);
    expect(c.state.settings.rate).toBe(0);
  },
);

test("switching species discards a pending tick and restores the selected growth settings", async () => {
  const { controller, finish } = pending();
  controller.send({ type: "Speed", value: 2 });
  controller.send({ type: "Edit", values: { angle: 33, intensity: 0.8 } });
  controller.send({ type: "Edit", values: { species: "birch" } });
  const birch = controller.state.tree;
  expect(birch).toMatchObject({ species: "birch", runId: 2, tick: 0 });
  expect(controller.state.settings).toMatchObject({
    speed: 2,
    intensity: 0.8,
    angle: 38,
  });
  await finish();
  expect(controller.state.tree).toBe(birch);
  expect(birch.tick).toBe(0);
  controller.send({ type: "Edit", values: { species: "maple" } });
  expect(controller.state.settings.angle).toBe(defaults.angle);
});
