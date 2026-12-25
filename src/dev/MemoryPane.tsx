import type { Scene } from "@babylonjs/core/scene";
import {
  ShowInspector,
  ShellServiceIdentity,
  type IShellService,
} from "@babylonjs/inspector";
import { makeStyles, ProgressBar, tokens } from "@fluentui/react-components";
import { DeveloperBoardRegular } from "@fluentui/react-icons";
import { useEffect, useState } from "react";
import { type GpuMemory, memoryBudget, MiB } from "./gpuMemory";

const useStyles = makeStyles({
  pane: {
    boxSizing: "border-box",
    maxHeight: "100%",
    padding: "12px 16px",
    overflowY: "auto",
    fontVariantNumeric: "tabular-nums",
    fontSize: tokens.fontSizeBase200,
  },
  total: {
    fontSize: tokens.fontSizeBase600,
    fontWeight: tokens.fontWeightSemibold,
    lineHeight: tokens.lineHeightBase600,
    marginBottom: "8px",
  },
  rows: {
    display: "grid",
    gridTemplateColumns: "1fr auto",
    gap: "6px 12px",
    borderTop: "1px solid " + tokens.colorNeutralStroke2,
    paddingTop: "12px",
    "& dd": { margin: 0, textAlign: "right" },
  },
  note: {
    color: tokens.colorNeutralForeground2,
    lineHeight: tokens.lineHeightBase200,
  },
});

function size(bytes: number) {
  return (bytes / MiB).toFixed(2) + " MiB";
}

function MemoryPane({
  canvas,
  memory,
}: {
  canvas: HTMLCanvasElement;
  memory: GpuMemory;
}) {
  const styles = useStyles();
  const [stats, setStats] = useState(() => memory.snapshot());

  useEffect(() => {
    const timer = window.setInterval(() => setStats(memory.snapshot()), 500);
    return () => window.clearInterval(timer);
  }, [memory]);

  const { width, height } = canvas;
  const budget = memoryBudget(width, height);
  const usage = stats.total / budget;

  return (
    <section className={styles.pane} aria-label="GPU memory estimate">
      <div>Estimated total</div>
      <div className={styles.total}>{size(stats.total)}</div>
      <ProgressBar
        aria-label="Project budget used"
        value={Math.min(usage, 1)}
        color={usage > 1 ? "error" : usage >= 0.9 ? "warning" : "brand"}
        thickness="large"
      />
      <p>
        {(usage * 100).toFixed(1)}% of {budget / MiB} MiB project budget
      </p>
      <dl className={styles.rows}>
        <dt>Drawing buffer</dt>
        <dd>
          {width} × {height}
        </dd>
        <dt>Session peak</dt>
        <dd>{size(stats.peak)}</dd>
      </dl>
      <dl className={styles.rows}>
        {Object.entries(stats.bytes).map(([label, bytes]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt>{label}</dt>
            <dd>{size(bytes)}</dd>
          </div>
        ))}
      </dl>
      <dl className={styles.rows}>
        <dt>Active textures</dt>
        <dd>{stats.textures}</dd>
        <dt>Active buffers</dt>
        <dd>{stats.buffers}</dd>
      </dl>
      <p className={styles.note}>
        The peak includes temporary allocations when Inspector opens or the
        canvas resizes. The budget is a project target.
      </p>
      <p className={styles.note}>
        Estimated from WebGPU textures and buffers. Excludes presentation
        surfaces, browser compositing and driver overhead.
      </p>
    </section>
  );
}

export function showInspector(
  scene: Scene,
  canvas: HTMLCanvasElement,
  memory: GpuMemory,
) {
  const inspector = ShowInspector(scene, {
    layoutMode: "inline",
    leftPaneDefaultCollapsed: true,
    serviceDefinitions: [
      {
        friendlyName: "GPU Memory",
        consumes: [ShellServiceIdentity],
        factory: (shell: IShellService) =>
          shell.addSidePane({
            key: "GpuMemory",
            title: "GPU Memory",
            horizontalLocation: "right",
            verticalLocation: "top",
            order: 310,
            icon: DeveloperBoardRegular,
            teachingMoment: false,
            content: () => <MemoryPane canvas={canvas} memory={memory} />,
          }),
      },
    ],
  });
  scene.onDisposeObservable.addOnce(() => void inspector.dispose());
}
