import { Button, Select } from "@fluentui/react-components";
import { Play20Filled, Pause20Filled } from "@fluentui/react-icons";
import type { Controller } from "../controller";
import type { Summary } from "./snapshot";

interface Props {
  controller: Controller;
  summary: Summary;
}

export function Playback({ controller, summary }: Props) {
  const paused = summary.status === "Paused";
  const playAction = paused ? "Resume" : "Pause";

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
        shape="circular"
        appearance="primary"
        aria-label={playAction}
        title={playAction}
        icon={paused ? <Play20Filled /> : <Pause20Filled />}
        onClick={() => controller.send({ type: playAction })}
      />
      <Select
        aria-label="Speed"
        value={summary.settings.speed}
        onChange={(_, data) =>
          controller.send({ type: "Speed", value: Number(data.value) })
        }
      >
        {[0.1, 1, 5, 10, 50, 100].map((speed) => (
          <option key={speed} value={speed}>
            {speed}×
          </option>
        ))}
      </Select>
    </section>
  );
}
