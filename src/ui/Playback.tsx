import { Button } from "@fluentui/react-components";
import { useEffect, useRef } from "react";
import type { Controller } from "../controller";
import { PLAYBACK_SPEEDS, seasonIndex, SEASONS, YEAR_SECONDS } from "../time";
import type { Summary } from "./snapshot";

interface Props {
  controller: Controller;
  summary: Summary;
}

function Timeline({ controller, summary }: Props) {
  const paused = summary.status === "Paused";
  const phase = summary.season;
  const active = seasonIndex(phase);
  const label = SEASONS[active];
  const title = paused
    ? "Preview a season without changing tree age"
    : "Pause to preview a season";
  const fill = useRef<HTMLSpanElement>(null);

  // Move only the marker between commits. Never run a separate playback clock
  // or ask React to render the panel on every animation frame.
  useEffect(() => {
    const bar = fill.current;
    if (!bar || summary.status !== "Running") {
      return;
    }

    let frame: number;
    const update = () => {
      bar.style.width = `${controller.state.season * 100}%`;
      frame = requestAnimationFrame(update);
    };
    update();

    return () => cancelAnimationFrame(frame);
  }, [controller, summary.status]);

  return (
    <div className="timeline" data-season={label} title={title}>
      <div className="season-track">
        <span
          ref={fill}
          className="season-fill"
          style={{ width: `${phase * 100}%` }}
        />
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={phase}
          aria-label="Season preview"
          aria-valuetext={label}
          disabled={!paused}
          onChange={(event) =>
            controller.previewSeason(event.currentTarget.valueAsNumber)
          }
        />
      </div>
      <div className="season-names">
        {SEASONS.map((name, index) => (
          <button
            key={name}
            type="button"
            disabled={!paused}
            aria-current={index === active ? "true" : undefined}
            onClick={() =>
              controller.previewSeason((index + 0.5) / SEASONS.length)
            }
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Playback({ controller, summary }: Props) {
  const playAction = summary.status === "Paused" ? "Resume" : "Pause";
  return (
    <section aria-label="Playback" className="playback surface">
      {summary.error && <div role="alert">{summary.error}</div>}
      {!summary.error && summary.lagging && summary.status === "Running" && (
        <div role="status">
          Running below target · {summary.speed.toFixed(1)}×
        </div>
      )}
      <Button
        id="play"
        appearance="primary"
        disabled={summary.status === "Pausing"}
        onClick={() => controller.send({ type: playAction })}
      >
        {playAction}
      </Button>
      <Timeline controller={controller} summary={summary} />
      <div role="group" aria-label="Speed" className="speeds">
        {PLAYBACK_SPEEDS.map((speed) => (
          <button
            key={speed}
            type="button"
            aria-pressed={summary.settings.speed === speed}
            title={`${YEAR_SECONDS / speed} seconds per year`}
            onClick={() => controller.send({ type: "Speed", value: speed })}
          >
            {speed}×
          </button>
        ))}
      </div>
    </section>
  );
}
