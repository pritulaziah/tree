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
import { ranges, validSeed as isValidSeed, type Settings } from "../settings";
import { isSpecies, speciesProfiles } from "../species";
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
            const precision = Math.round(-Math.log10(step));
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
  const validSeed = seed.trim() !== "" && isValidSeed(seedNumber);

  function edit(values: Partial<Settings>) {
    const before = controller.state.settings;
    controller.send({ type: "Edit", values });
    return controller.state.settings !== before;
  }

  function range(
    name: keyof typeof ranges,
    label: string,
    hint: string,
    step = 0.01,
  ) {
    const [min, max] = ranges[name];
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
          Species
          <Select
            size="small"
            aria-label="Species"
            value={settings.species}
            onChange={(_, { value }) => {
              if (isSpecies(value)) {
                edit({ species: value });
                setSeed(String(controller.state.settings.seed));
              }
            }}
          >
            {Object.entries(speciesProfiles).map(([id, profile]) => (
              <option key={id} value={id}>
                {profile.label}
              </option>
            ))}
          </Select>
        </label>
        <small>Changing species restarts growth with the current seed.</small>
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
          "Scale the rate at which buds build up growth credit.",
        )}
        {range(
          "angle",
          "Branch angle (°)",
          "Set the departure angle for unopened buds. A blocked shoot may turn to find room.",
          1,
        )}
        {range(
          "length",
          "Internode (m)",
          "Set the base length of a new stem segment.",
          0.001,
        )}
        {range(
          "dominance",
          "Apical dominance",
          "Higher values favor the leading tip over nearby lateral buds.",
        )}
      </Group>
      <Group title="Tropisms">
        {range(
          "light",
          "Phototropism",
          "Steer new growth toward available light.",
        )}
        {range(
          "up",
          "Upward bias",
          "Favor upward growth even when light comes from the side.",
        )}
      </Group>
      <Group title="Space">
        {range(
          "radius",
          "Attraction radius (m)",
          "Buds compete for points within this radius. Keep it above the kill distance.",
        )}
        {range(
          "kill",
          "Kill distance (m)",
          "Remove attraction points reached by growing shoots. Keep this below the attraction radius.",
        )}
        {range(
          "density",
          "Density",
          "Scale the number of attraction points in open space.",
        )}
      </Group>
      <Group title="Light">
        <small>
          The tree grows under diffuse seasonal light. Scene lighting stays
          independent.
        </small>
        {range(
          "intensity",
          "Light intensity",
          "Scale the seasonal light available to the tree. Zero stops photosynthesis.",
        )}
        {toggle("shade", "Self-shading")}
        {range(
          "absorption",
          "Light absorption",
          "With self-shading enabled, higher values let less light through the canopy.",
        )}
      </Group>
      <Group title="Appearance">
        {range("bark", "Bark relief", "Adjust the apparent depth of the bark.")}
        {toggle("leafMaterial", "Detailed leaf material")}
        {range(
          "translucency",
          "Leaf translucency",
          "Adjust light visible through backlit leaves.",
        )}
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
