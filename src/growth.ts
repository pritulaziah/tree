import {
  V,
  validate,
  variation,
  living,
  type Tree,
  type Bud,
  type Segment,
} from "./model";
import { rad, type Settings } from "./maple";
import type { Sun } from "./sun";
import type { Summary } from "./gpu/steering";

function base(segs: Segment[], s: Segment) {
  return segs[s.parentId - 1]?.tip ?? V.Zero();
}
function crosses(segments: Segment[], parent: Segment, tip: V) {
  const axis = tip.subtract(parent.tip);
  if (
    tip.y <= 0 ||
    V.Dot(
      axis.normalizeToNew(),
      parent.tip.subtract(base(segments, parent)).normalize(),
    ) < -0.6
  )
    return true;
  for (const s of segments) {
    if (s === parent) continue;
    const start = base(segments, s);
    const other = s.tip.subtract(start);
    const delta = parent.tip.subtract(start);
    const a = axis.lengthSquared(),
      b = V.Dot(axis, other),
      c = other.lengthSquared(),
      d = V.Dot(axis, delta),
      e = V.Dot(other, delta);
    const clamp = (x: number) => Math.max(0, Math.min(x, 1));
    let u = clamp((b * e - c * d) / Math.max(1e-14, a * c - b * b));
    const v = clamp((e + u * b) / c);
    u = clamp((v * b - d) / a);
    if (s.parentId === parent.id) u = 1;
    if (
      delta.add(axis.scale(u)).subtract(other.scale(v)).lengthSquared() <
      (s.radius + 0.004) ** 2
    )
      return true;
  }
  return false;
}
function extend(t: Tree, b: Bud, axis: V, s: Settings) {
  const p = t.segments[b.segmentId - 1];
  const rand = (purpose: number) => variation(t.seed, b.id, t.tick, purpose);
  const order = p.order + Number(b.lateral);
  const length =
    s.length * (0.85 + 0.3 * rand(0)) * Math.max(0.62, 1 - order * 0.08);
  if (V.Dot(axis, p.tip.subtract(base(t.segments, p)).normalize()) < -0.6)
    return;
  const direction = axis.clone();
  if (order === 0) direction.addInPlace(V.Up().scale(2.4)).normalize();
  else {
    // Keep a lateral's outward momentum as the leading end turns toward light.
    const old = b.axis;
    direction.copyFrom(
      V.Lerp(old, direction, order === 1 ? 0.13 : 0.29).normalize(),
    );
    if (order === 1 && b.lateral) direction.y *= 0.72;
    direction.normalize();
    if (order === 1 && !b.lateral) {
      const out = new V(p.tip.x, 0, p.tip.z).normalize();
      direction.addInPlace(out.scale(0.075)).normalize();
    }
  }
  const tip = p.tip.add(direction.scale(length));
  if (crosses(t.segments, p, tip)) {
    b.credit = 1;
    return;
  }
  b.state = "Spent";
  b.credit -= 1;
  const angle = p.angle + Math.PI / 2 + 0.19 * (rand(1) - 0.5);
  const segmentId = t.segments.length + 1;
  t.segments.push({
    id: segmentId,
    parentId: p.id,
    tip,
    radius: 0.003,
    birthTick: t.tick,
    order,
    angle,
  });
  function bud(axis: V, lateral: boolean) {
    t.buds.push({
      id: t.buds.length + 1,
      segmentId,
      axis,
      credit: 0,
      state: lateral ? "Dormant" : "Active",
      stress: 0,
      lateral,
    });
  }
  bud(direction, false);
  const x = V.Cross(
    direction,
    Math.abs(direction.z) > 0.95 ? V.Right() : V.Forward(),
  ).normalize();
  const right = x
    .scale(Math.cos(angle))
    .add(V.Cross(direction, x).scale(Math.sin(angle)));
  const theta = (s.angle + 6 * (rand(2) - 0.5)) * rad;
  for (const side of [-1, 1]) {
    bud(
      direction
        .scale(Math.cos(theta))
        .add(right.scale(side * Math.sin(theta)))
        .normalize(),
      true,
    );
    t.leaves.push({
      id: t.leaves.length + 1,
      segmentId,
      side,
      area: 0,
      normal: V.Up()
        .add(right.scale(0.32 * side))
        .normalize(),
    });
  }
}
export function grow(
  tree: Tree,
  summary: Summary,
  sun: Sun,
  s: Settings,
): Tree {
  if (
    summary.runId !== tree.runId ||
    summary.revision !== tree.revision ||
    summary.tick !== tree.tick ||
    summary.income.length !== tree.segments.length
  )
    throw Error("Stale field revision");
  const t: Tree = {
    ...tree,
    tick: tree.tick + 1,
    revision: tree.revision + 1,
    segments: tree.segments.map((v) => ({ ...v })),
    buds: tree.buds.map((v) => ({ ...v })),
    leaves: tree.leaves.map((v) => ({ ...v })),
  };
  const n = t.segments.length;
  const income = summary.income.reduce((x, y) => x + y, 0) * 1.65;
  const reserve = Math.max(
    0,
    Math.min(4 + n * 0.03, t.reserve + income - n * 0.0001),
  );
  const capacity =
    (Math.min(1.15, 0.047 + n * 0.012) * s.rate) /
    (1 + Math.max(0, t.tick - 2650) / 420);
  const budget = Math.min(reserve, capacity * (sun.daylight > 0 ? 1 : s.night));
  const demand = new Float64Array(n);
  const leader = new Set(
    t.buds.filter((b) => living(b) && !b.lateral).map((b) => b.segmentId),
  );
  const weights = summary.buds.map((r) => {
    const b = t.buds[r.id - 1],
      p = t.segments[b.segmentId - 1];
    if (
      !living(b) ||
      !Number.isFinite(r.exposure + r.demand + r.axis.length()) ||
      r.exposure < 0 ||
      r.exposure > 1 ||
      r.demand < 0
    )
      throw Error("Invalid bud sample");
    if (sun.daylight > 0)
      b.stress = r.exposure < 0.15 ? b.stress + 1 : Math.max(0, b.stress - 2);
    if (b.stress >= s.cycle * 10) b.state = "Dormant";
    if (b.stress >= s.cycle * 30 && !reserve) b.state = "Dead";
    const suppression =
      leader.has(p.id) && b.lateral
        ? 1 - (0.9 * s.dominance) / (1 + t.tick / 2500 + p.order * 0.22)
        : 1;
    const age = t.tick - p.birthTick;
    const maturity = b.lateral ? Math.min(1, 0.05 + age / 140) : 1;
    // A young maple invests in a leader. Once the first scaffolds emerge,
    // persistent terminals on major limbs win a greater share of each grant.
    const aboveTrunk = p.tip.y / (s.length * 10);
    const activation =
      b.lateral && p.order === 0 && aboveTrunk < 1
        ? Math.max(0.01, 1 - s.dominance * 1.65)
        : 1;
    const leaderVigor = 1 / (1 + Math.max(0, aboveTrunk - 1.3) * 3);
    let scaffoldLength = 0;
    if (p.order === 1) {
      let limb = p;
      while (limb.order === 1) {
        scaffoldLength++;
        limb = t.segments[limb.parentId - 1];
      }
    }
    const fork = Math.max(0, Math.min(1, (scaffoldLength - 8) / 5));
    const vigor = b.lateral
      ? p.order === 1
        ? 0.2 + fork * 1.25
        : 0.35
      : p.order === 0
        ? leaderVigor
        : p.order === 1
          ? 2.45 - fork * 2
          : 1.23;
    const value = living(b)
      ? (r.demand * suppression * vigor * maturity * activation) /
        (1 + 0.35 * p.order)
      : 0;
    demand[p.id - 1] += value;
    return value;
  });
  for (let i = n - 1; i > 0; i--)
    demand[t.segments[i].parentId - 1] += demand[i];
  t.reserve = reserve;
  const pending: { b: Bud; axis: V }[] = [];
  summary.buds.forEach((r, i) => {
    const b = t.buds[r.id - 1];
    if (!living(b)) return;
    const grant = Math.min(
      1 - b.credit,
      (budget * weights[i]) / (demand[0] || 1),
    );
    b.credit += grant;
    t.reserve -= grant;
    if (
      b.credit >= 1 &&
      s.rate &&
      (sun.direct > 0 || s.night > 0) &&
      b.stress < s.cycle * 10
    ) {
      b.state = "Active";
      pending.push({ b, axis: r.axis });
    }
  });
  t.reserve = Math.max(0, t.reserve);
  pending.sort((a, b) => b.b.credit - a.b.credit || a.b.id - b.b.id);
  for (const { b, axis } of pending) extend(t, b, axis, s);
  const support = new Float64Array(t.segments.length),
    alive = new Set(t.buds.filter(living).map((b) => b.segmentId));
  for (let i = t.segments.length - 1; i >= 0; i--) {
    const seg = t.segments[i];
    const target =
      Math.sqrt(0.000009 + support[i]) * (seg.order === 0 ? 1.006 : 1);
    seg.radius = Math.max(
      seg.radius,
      seg.radius + 0.06 * (target - seg.radius),
    );
    if (seg.parentId) {
      support[seg.parentId - 1] += seg.radius ** 2;
      if (alive.has(seg.id)) alive.add(seg.parentId);
    }
  }
  for (const l of t.leaves) {
    const p = t.segments[l.segmentId - 1];
    const live = alive.has(p.id) && p.radius < 0.018;
    l.area = live
      ? Math.min(0.012, l.area + 0.0006)
      : Math.max(0, l.area - 0.0002);
  }
  validate(t);
  return t;
}
