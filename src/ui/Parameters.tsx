import { memo, useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Button,
  Input,
  Select,
  Slider,
  SpinButton,
  Switch,
  Tooltip,
} from "@fluentui/react-components";
import { Info16Regular } from "@fluentui/react-icons";
import type { Controller } from "../controller";
import type { Settings } from "../maple";
import type { CameraControls, CameraMode } from "../view/camera";

type Key<T> = {
  [K in keyof Settings]: Settings[K] extends T ? K : never;
}[keyof Settings];

export interface ParameterPanelProps {
  controller: Controller;
  camera: CameraControls;
  settings: Settings;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AccordionItem value={title}>
      <AccordionHeader>{title}</AccordionHeader>
      <AccordionPanel>{children}</AccordionPanel>
    </AccordionItem>
  );
}

interface ParameterProps {
  label: string;
  hint: string;
  name: string;
  min: number;
  max: number;
  step: number;
  value: number;
  change: (value: number) => boolean;
}

function Parameter({
  label,
  hint,
  name,
  min,
  max,
  step,
  value,
  change,
}: ParameterProps) {
  // An invalid edit does not publish a new snapshot. Reset the numeric draft
  // to the last committed value even when the controller stays silent.
  const [revision, resetDraft] = useState(0);
  function commit(next: number | null | undefined) {
    if (
      next == null ||
      !Number.isFinite(next) ||
      next < min ||
      next > max ||
      !change(next)
    ) {
      resetDraft((previous) => previous + 1);
    }
  }

  return (
    <div className="parameter">
      <div className="parameter-title">
        {label}
        <Tooltip content={hint} relationship="description">
          <Button
            size="small"
            appearance="transparent"
            aria-label={"About " + label}
            icon={<Info16Regular />}
          />
        </Tooltip>
      </div>
      <div className="pair">
        <Slider
          name={name}
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(_, data) => commit(data.value)}
        />
        <SpinButton
          key={revision}
          aria-label={label + " value"}
          size="small"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(_, data) => {
            // Arrow steps supply a number. Typing and pressing Enter or
            // leaving the field supplies only the unparsed display text.
            const text = data.displayValue?.trim().replace(",", ".");
            const next = data.value ?? (text ? Number(text) : NaN);
            const precision = step === 1 ? 0 : 2;
            commit(Number(next.toFixed(precision)));
          }}
        />
      </div>
    </div>
  );
}

function Parameters({ controller, camera, settings }: ParameterPanelProps) {
  // Changing the seed only affects the next reset.
  const [seed, setSeed] = useState(String(settings.seed));
  const seedNumber = Number(seed);
  const validSeed =
    seed.trim() !== "" &&
    Number.isInteger(seedNumber) &&
    seedNumber >= 0 &&
    seedNumber <= 4294967295;

  function edit(values: Partial<Settings>) {
    const before = controller.state.settings;
    controller.send({ type: "Edit", values });
    return controller.state.settings !== before;
  }

  function range(
    name: Key<number>,
    label: string,
    min: number,
    max: number,
    hint: string,
    step = 0.01,
  ) {
    return (
      <Parameter
        key={name}
        name={name}
        label={label}
        hint={hint}
        min={min}
        max={max}
        step={step}
        value={settings[name]}
        change={(value) => edit({ [name]: value })}
      />
    );
  }

  function toggle(name: Key<boolean>, label: string) {
    return (
      <Switch
        name={name}
        label={label}
        checked={settings[name]}
        onChange={(_, data) => edit({ [name]: data.checked })}
      />
    );
  }

  return (
    <Accordion multiple collapsible defaultOpenItems={["Simulation", "Camera"]}>
      <Group title="Simulation">
        <label className="field">
          Seed
          <Input
            id="seed"
            size="small"
            aria-label="Seed"
            type="number"
            min={0}
            max={4294967295}
            value={seed}
            onChange={(_, data) => setSeed(data.value)}
          />
        </label>
        <small>
          {validSeed
            ? "Applies on reset."
            : "Enter an integer from 0 to 4294967295."}
        </small>
        <div className="pair">
          <Button
            size="small"
            disabled={!validSeed}
            onClick={() => {
              edit({ seed: seedNumber });
              controller.send({ type: "Reset" });
            }}
          >
            Reset
          </Button>
          <Button
            size="small"
            onClick={() => {
              controller.send({ type: "Randomize" });
              setSeed(String(controller.state.settings.seed));
            }}
          >
            Randomize
          </Button>
        </div>
      </Group>
      <Group title="Camera">
        <label className="field">
          Mode
          <Select
            id="camera"
            size="small"
            aria-label="Camera mode"
            defaultValue={camera.mode}
            onChange={(_, data) => camera.setMode(data.value as CameraMode)}
          >
            <option>Follow</option>
            <option>Free</option>
          </Select>
        </label>
        <div className="pair">
          <Button size="small" onClick={() => camera.frameTree()}>
            Frame Tree
          </Button>
          <Button size="small" onClick={() => camera.resetView()}>
            Reset View
          </Button>
        </div>
      </Group>
      <Group title="Growth">
        {range(
          "rate",
          "Growth rate",
          0,
          3,
          "Scale the rate at which buds build up growth credit.",
        )}
        {range(
          "angle",
          "Branch angle (°)",
          10,
          85,
          "Set the angle between a new lateral shoot and its parent.",
          1,
        )}
        {range(
          "length",
          "Internode (m)",
          0.03,
          0.4,
          "Set the base length of a new stem segment.",
        )}
        {range(
          "dominance",
          "Apical dominance",
          0,
          1,
          "Higher values favor the leading tip over nearby lateral buds.",
        )}
      </Group>
      <Group title="Tropisms">
        {range(
          "light",
          "Phototropism",
          0,
          2,
          "Steer new growth toward available light.",
        )}
        {range(
          "up",
          "Upward bias",
          0,
          2,
          "Favor upward growth even when light comes from the side.",
        )}
      </Group>
      <Group title="Space">
        {range(
          "radius",
          "Attraction radius (m)",
          0.02,
          2,
          "Buds compete for points within this radius. Keep it above the kill distance.",
        )}
        {range(
          "kill",
          "Kill distance (m)",
          0.01,
          1,
          "Remove attraction points reached by growing shoots. Keep this below the attraction radius.",
        )}
        {range(
          "density",
          "Density",
          0,
          3,
          "Scale the number of attraction points in open space.",
        )}
      </Group>
      <Group title="Sun">
        <label className="field">
          Mode
          <Select
            id="sun-mode"
            size="small"
            aria-label="Sun mode"
            value={settings.mode}
            onChange={(_, data) =>
              edit({ mode: data.value as Settings["mode"] })
            }
          >
            <option>Dynamic</option>
            <option>Static</option>
          </Select>
        </label>
        {settings.mode === "Static" ? (
          <>
            {range(
              "azimuth",
              "Azimuth (°)",
              0,
              360,
              "Rotate the sun clockwise from north.",
              1,
            )}
            {range(
              "elevation",
              "Elevation (°)",
              -90,
              90,
              "Negative angles place the sun below the horizon.",
              1,
            )}
          </>
        ) : (
          range(
            "cycle",
            "Cycle (s)",
            10,
            300,
            "Set the length of a full day and night in simulation seconds.",
            1,
          )
        )}
        {range(
          "intensity",
          "Intensity",
          0,
          2,
          "Scale direct sunlight during the day.",
        )}
        {range(
          "night",
          "Night growth",
          0,
          1,
          "Set the fraction of growth supported by reserves at night.",
        )}
        {toggle("shade", "Self-shading")}
      </Group>
      <Group title="Appearance">
        {range(
          "bark",
          "Bark relief",
          0,
          1,
          "Adjust the apparent depth of the bark.",
        )}
        {range(
          "translucency",
          "Leaf translucency",
          0,
          1,
          "Adjust light visible through backlit leaves.",
        )}
        {range("glow", "Sky glow", 0, 1, "Adjust the glow around the sun.")}
      </Group>
      <Group title="Layers">
        <div className="layer-switches">
          {toggle("skeleton", "Skeleton")}
          {toggle("buds", "Buds")}
          {toggle("attractors", "Attractors")}
          {toggle("vectors", "Growth vectors")}
          {toggle("exposure", "Exposure")}
        </div>
      </Group>
    </Accordion>
  );
}

// Slider and switch values only change on settings edits, not on every tick.
export default memo(Parameters);
