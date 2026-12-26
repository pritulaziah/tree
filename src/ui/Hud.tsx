import type { Summary } from "./snapshot";

export function Hud({ summary }: { summary: Summary }) {
  return (
    <section className="hud surface" aria-label="Tree measurements">
      <dl>
        <div>
          <dt>Age</dt>
          <dd>
            {summary.age.toFixed(2)} <small>yr</small>
          </dd>
        </div>
        <div>
          <dt>Height</dt>
          <dd>
            {summary.height.toFixed(2)} <small>m</small>
          </dd>
        </div>
        <div>
          <dt>Branches</dt>
          <dd>{summary.branches}</dd>
        </div>
        <div>
          <dt>
            {summary.settings.species === "pine" ? "Needle tufts" : "Leaves"}
          </dt>
          <dd>{summary.leaves.toLocaleString("en-US")}</dd>
        </div>
      </dl>
    </section>
  );
}
