import { test, expect } from "vitest";
import { openScene } from "../src/scene";
import { Controller } from "../src/controller";
import { Fields } from "../src/gpu/fields";
import { defaults } from "../src/maple";
import { attachInspector } from "../src/inspector";
test("reopeningDoesNotDuplicateSteps", async () => {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const scene = await openScene(canvas);
  const c = new Controller(new Fields(scene.getEngine() as any), defaults);
  c.send({ type: "Pause" });
  const stop = attachInspector(scene, c);
  function findPane(
    root: Document | ShadowRoot = document,
  ): HTMLElement | null {
    const pane = root.querySelector<HTMLElement>(".maple");
    if (pane) return pane;
    for (const e of root.querySelectorAll("*"))
      if (e.shadowRoot) {
        const result = findPane(e.shadowRoot);
        if (result) return result;
      }
    return null;
  }
  const wait = () => new Promise((r) => setTimeout(r, 850));
  await wait();
  expect(findPane()?.innerText).toContain("Playback");
  findPane()!
    .querySelector("input[type=number]")!
    .dispatchEvent(
      new KeyboardEvent("keydown", { key: "h", bubbles: true, composed: true }),
    );
  await wait();
  expect(findPane()?.innerText).toContain("Playback");
  for (let i = 0; i < 4; i++) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
    await wait();
    expect(!!findPane()).toBe(i % 2 === 1);
  }
  await wait();
  const step = Array.from(findPane()!.querySelectorAll("button")).find(
    (b) => b.textContent === "Step",
  )!;
  step.click();
  await new Promise((r) => setTimeout(r, 500));
  expect(c.state.tree.tick).toBe(1);
  await stop();
  scene.getEngine().dispose();
  canvas.remove();
});
test("rejectsInvalidDistances", () => {
  const c = new Controller({} as any, defaults);
  c.send({ type: "Edit", values: { kill: 2 } });
  expect(c.state.settings.kill).toBe(0.1);
});
test("overlaysPreserveGrowth", () => {
  const c = new Controller({} as any, defaults);
  const t = c.state.tree;
  c.send({ type: "Edit", values: { exposure: true } });
  expect(c.state.tree).toBe(t);
});
test("orbitWhilePaused", () => {
  const c = new Controller({} as any, defaults);
  c.send({ type: "Pause" });
  c.frame(0);
  c.frame(10000);
  expect(c.state.tree.tick).toBe(0);
});
test("overlaysStayCommittedDuringReset", async () => {
  const scene = await openScene(document.createElement("canvas"));
  const f = new Fields(scene.getEngine() as any);
  const c = new Controller(f, { ...defaults, exposure: true, vectors: true });
  c.send({ type: "Advance", value: 1 / 75 });
  await new Promise<void>((resolve) =>
    c.subscribe((s) => {
      if (s.status === "Paused") resolve();
    }),
  );
  const shown = c.state.display;
  c.send({ type: "Step" });
  expect(c.state.display).toBe(shown);
  c.send({ type: "Reset" });
  await new Promise((r) => setTimeout(r, 100));
  expect(c.state.display).toBeNull();
  scene.getEngine().dispose();
});
