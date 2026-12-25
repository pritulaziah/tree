import {
  type ComponentType,
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Button,
  FluentProvider,
  webDarkTheme,
  type Theme,
} from "@fluentui/react-components";
import {
  Options20Regular,
  EyeOff20Regular,
  Eye20Regular,
  Dismiss20Regular,
} from "@fluentui/react-icons";
import type { Controller } from "../controller";
import type { CameraControls } from "../view/camera";
import { createSummaryStore } from "./snapshot";
import type { ParameterPanelProps } from "./Parameters";
import { Hud } from "./Hud";
import { Playback } from "./Playback";
import "./overlay.css";

// A failed optional download should leave playback and the HUD available.
const Parameters = lazy<ComponentType<ParameterPanelProps>>(() =>
  import("./Parameters").catch((error) => {
    console.error("Could not load parameters", error);
    return {
      default: () => (
        <p role="alert">Parameters unavailable. Reload to try again.</p>
      ),
    };
  }),
);

const theme: Theme = {
  ...webDarkTheme,
  colorNeutralBackground1: "#192522",
  colorNeutralBackground2: "#23332e",
  colorNeutralStroke1: "#50605b",
  colorNeutralForeground1: "#f3f6ef",
  colorNeutralForeground2: "#c1cec5",
  colorBrandBackground: "#acd6aa",
  colorBrandBackgroundHover: "#c2eabe",
  colorBrandBackgroundPressed: "#8fbe8e",
  colorBrandForeground1: "#b7e5b3",
  colorBrandStroke1: "#addaaa",
  colorCompoundBrandBackground: "#addaaa",
  colorCompoundBrandBackgroundHover: "#c5ecc0",
  colorCompoundBrandBackgroundPressed: "#91bf92",
  colorCompoundBrandStroke: "#addaaa",
  colorNeutralForegroundOnBrand: "#152c21",
  borderRadiusMedium: "7px",
};

interface AppProps {
  controller: Controller;
  camera: CameraControls;
  store: ReturnType<typeof createSummaryStore>;
}

function App({ controller, camera, store }: AppProps) {
  const summary = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [visible, setVisible] = useState(true);
  // Once opened, retain the editor subtree so drafts survive collapse and H.
  const [panel, setPanel] = useState<"unloaded" | "open" | "closed">(
    "unloaded",
  );
  const open = panel === "open";

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event
          .composedPath()
          .some(
            (node) =>
              node instanceof HTMLElement &&
              (node.matches("input, select, textarea, [role=slider]") ||
                node.isContentEditable),
          )
      ) {
        return;
      }
      if (event.key.toLowerCase() === "h") {
        setVisible((value) => !value);
      } else if (event.key === "Escape") {
        setPanel((value) => (value === "open" ? "closed" : value));
      }
    }

    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <FluentProvider theme={theme} className="maple-ui">
      {!visible && (
        <Button
          className="restore"
          icon={<Eye20Regular />}
          onClick={() => setVisible(true)}
        >
          Show controls · H
        </Button>
      )}
      <div hidden={!visible} className="overlay" data-open={open}>
        <Hud summary={summary} />
        <div className="actions surface">
          <Button
            appearance="transparent"
            icon={<EyeOff20Regular />}
            aria-label="Hide controls"
            title="Hide controls (H)"
            onClick={() => setVisible(false)}
          />
          <Button
            appearance="transparent"
            icon={open ? <Dismiss20Regular /> : <Options20Regular />}
            aria-expanded={open}
            onClick={() => setPanel(open ? "closed" : "open")}
          >
            Parameters
          </Button>
        </div>
        {panel !== "unloaded" && (
          <aside
            aria-label="Parameters"
            hidden={!open}
            className="parameters surface"
          >
            <Suspense fallback={<p>Loading controls…</p>}>
              <Parameters
                controller={controller}
                camera={camera}
                settings={summary.settings}
              />
            </Suspense>
          </aside>
        )}
        <Playback controller={controller} summary={summary} />
      </div>
    </FluentProvider>
  );
}

export function mountPanel(
  host: HTMLElement,
  controller: Controller,
  camera: CameraControls,
) {
  const container = document.createElement("div");
  host.append(container);
  const store = createSummaryStore(controller);
  const root = createRoot(container);
  root.render(<App controller={controller} camera={camera} store={store} />);
  return () => {
    store.dispose();
    root.unmount();
    container.remove();
  };
}
