import {
  Vector3,
  validate,
  variation,
  living,
  type Tree,
  type Bud,
  type Segment,
} from "./model";
import { rad, type Settings } from "./maple";
import type { Summary } from "./gpu/steering";

import {
  FULL_LEAF_AREA,
  leafOpening,
  seasonalRates,
  type SeasonalRates,
} from "./phenology";

// Count active growth ticks only. Winter neither increases nor resets stress.
const SHADE_DORMANCY_TICKS = 15;

function segmentBase(segments: Segment[], segment: Segment) {
  return segments[segment.parentId - 1]?.tip ?? Vector3.Zero();
}

function intersectsWood(segments: Segment[], parent: Segment, tip: Vector3) {
  const shoot = tip.subtract(parent.tip);
  if (
    tip.y <= 0 ||
    Vector3.Dot(
      shoot.normalizeToNew(),
      parent.tip.subtract(segmentBase(segments, parent)).normalize(),
    ) < -0.6
  ) {
    return true;
  }

  // Reject a shoot if its centerline passes inside another branch.
  for (const neighbor of segments) {
    if (neighbor === parent) {
      continue;
    }

    const start = segmentBase(segments, neighbor);
    const branch = neighbor.tip.subtract(start);
    const offset = parent.tip.subtract(start);

    // Closest points on two finite segments. Clamp both parameters to [0, 1].
    const shootLengthSquared = shoot.lengthSquared();
    const alignment = Vector3.Dot(shoot, branch);
    const branchLengthSquared = branch.lengthSquared();
    const shootProjection = Vector3.Dot(shoot, offset);
    const branchProjection = Vector3.Dot(branch, offset);
    const clampFraction = (x: number) => Math.max(0, Math.min(x, 1));

    // Near-parallel axes make the denominator approach zero.
    let alongShoot = clampFraction(
      (alignment * branchProjection - branchLengthSquared * shootProjection) /
        Math.max(
          1e-14,
          shootLengthSquared * branchLengthSquared - alignment * alignment,
        ),
    );
    const alongBranch = clampFraction(
      (branchProjection + alongShoot * alignment) / branchLengthSquared,
    );
    alongShoot = clampFraction(
      (alongBranch * alignment - shootProjection) / shootLengthSquared,
    );

    // Siblings share a base by construction. Test the new tip instead.
    if (neighbor.parentId === parent.id) {
      alongShoot = 1;
    }

    if (
      offset
        .add(shoot.scale(alongShoot))
        .subtract(branch.scale(alongBranch))
        .lengthSquared() <
      (neighbor.radius + 0.004) ** 2
    ) {
      return true;
    }
  }
  return false;
}

function extend(tree: Tree, source: Bud, axis: Vector3, settings: Settings) {
  const parent = tree.segments[source.segmentId - 1];
  const random = (purpose: number) =>
    variation(tree.seed, source.id, tree.tick, purpose);

  const order = parent.order + Number(source.lateral);
  const length =
    settings.length *
    (0.85 + 0.3 * random(0)) *
    Math.max(0.62, 1 - order * 0.08);

  if (
    Vector3.Dot(
      axis,
      parent.tip.subtract(segmentBase(tree.segments, parent)).normalize(),
    ) < -0.6
  ) {
    return;
  }
  const direction = shootDirection(source, parent, axis, order);
  const tip = parent.tip.add(direction.scale(length));

  if (intersectsWood(tree.segments, parent, tip)) {
    // Keep one extension in reserve so a blocked bud can retry next tick.
    source.credit = 1;
    return;
  }

  source.state = "Spent";
  source.credit -= 1;

  // Successive pairs of maple buds rotate a quarter turn around the stem.
  const angle = parent.angle + Math.PI / 2 + 0.19 * (random(1) - 0.5);
  const segmentId = tree.segments.length + 1;
  tree.segments.push({
    id: segmentId,
    parentId: parent.id,
    tip,
    radius: 0.003,
    birthTick: tree.tick,
    order,
    angle,
  });

  attachBudsAndLeaves(tree, segmentId, direction, angle, settings, random(2));
}

function shootDirection(
  source: Bud,
  parent: Segment,
  axis: Vector3,
  order: number,
) {
  const direction = axis.clone();

  // Reinforce the trunk vertically while primary limbs spread away from it.
  if (order === 0) {
    direction.addInPlace(Vector3.Up().scale(2.4)).normalize();
  } else {
    // Keep a lateral's outward momentum as the leading end turns toward light.
    const previousAxis = source.axis;
    direction.copyFrom(
      Vector3.Lerp(
        previousAxis,
        direction,
        order === 1 ? 0.13 : 0.29,
      ).normalize(),
    );
    if (order === 1 && source.lateral) {
      direction.y *= 0.72;
    }
    direction.normalize();
    if (order === 1 && !source.lateral) {
      const outward = new Vector3(parent.tip.x, 0, parent.tip.z).normalize();
      direction.addInPlace(outward.scale(0.075)).normalize();
    }
  }
  return direction;
}

function attachBudsAndLeaves(
  tree: Tree,
  segmentId: number,
  direction: Vector3,
  angle: number,
  settings: Settings,
  angleVariation: number,
) {
  function addBud(axis: Vector3, lateral: boolean) {
    tree.buds.push({
      id: tree.buds.length + 1,
      segmentId,
      axis,
      credit: 0,
      state: lateral ? "Dormant" : "Active",
      stress: 0,
      lateral,
    });
  }

  addBud(direction, false);

  // Choose a reference axis that is not parallel to the shoot.
  const tangent = Vector3.Cross(
    direction,
    Math.abs(direction.z) > 0.95 ? Vector3.Right() : Vector3.Forward(),
  ).normalize();
  const right = tangent
    .scale(Math.cos(angle))
    .add(Vector3.Cross(direction, tangent).scale(Math.sin(angle)));
  const branchAngle = (settings.angle + 6 * (angleVariation - 0.5)) * rad;

  for (const side of [-1, 1]) {
    addBud(
      direction
        .scale(Math.cos(branchAngle))
        .add(right.scale(side * Math.sin(branchAngle)))
        .normalize(),
      true,
    );

    tree.leaves.push({
      id: tree.leaves.length + 1,
      segmentId,
      side,
      capacity: 0,
      area: 0,
      normal: Vector3.Up()
        .add(right.scale(0.32 * side))
        .normalize(),
    });
  }
}

// Compute a single budget for the whole tree before any new shoots appear.
function growthBudget(
  tree: Tree,
  summary: Summary,
  settings: Settings,
  rates: SeasonalRates,
) {
  const segmentCount = tree.segments.length;

  // GPU income already includes season, canopy attenuation and open area.
  // Convert the average light sample to growth credits exactly once.
  const income =
    rates.light > 0 ? summary.income.reduce((x, y) => x + y, 0) * 1.65 : 0;
  const maintenance = segmentCount * 0.0001 * rates.maintenance;

  // Photosynthesis replenishes the reserve before maintenance is deducted.
  tree.reserve = Math.max(
    0,
    Math.min(4 + segmentCount * 0.03, tree.reserve + income - maintenance),
  );

  // Existing tissues draw from the same reserve before buds receive credit.
  // The unit paid to create a shoot already includes its initial wood.
  fundTissues(tree, rates);

  // A tick covers several days. Spread spending over the entire growing
  // season and gradually reduce the rate as the tree matures.
  const capacity =
    (Math.min(1.55, 0.064 + segmentCount * 0.016) * settings.rate) /
    (1 + Math.max(0, tree.tick - 2650) / 420);
  return Math.min(tree.reserve, capacity);
}

function branchVigor(
  tree: Tree,
  parent: Segment,
  bud: Bud,
  aboveTrunk: number,
) {
  const leaderVigor = 1 / (1 + Math.max(0, aboveTrunk - 1.3) * 3);

  let scaffoldLength = 0;
  if (parent.order === 1) {
    let limb = parent;
    while (limb.order === 1) {
      scaffoldLength++;
      limb = tree.segments[limb.parentId - 1];
    }
  }

  // After eight segments, redirect a primary limb's resources into forks.
  const forkProgress = Math.max(0, Math.min(1, (scaffoldLength - 8) / 5));

  if (bud.lateral) {
    return parent.order === 1 ? 0.2 + forkProgress * 1.25 : 0.35;
  }

  if (parent.order === 0) {
    return leaderVigor;
  }

  return parent.order === 1 ? 2.45 - forkProgress * 2 : 1.23;
}

function measureDemand(
  tree: Tree,
  summary: Summary,
  settings: Settings,
  reserve: number,
  availableLight: number,
) {
  const segmentCount = tree.segments.length;
  const demand = new Float64Array(segmentCount);
  const leaders = new Set(
    tree.buds
      .filter((bud) => living(bud) && !bud.lateral)
      .map((bud) => bud.segmentId),
  );

  const weights = summary.buds.map((sample) => {
    const bud = tree.buds[sample.id - 1];
    const parent = tree.segments[bud.segmentId - 1];

    if (
      !living(bud) ||
      !Number.isFinite(
        sample.exposure +
          sample.transmission +
          sample.demand +
          sample.axis.length(),
      ) ||
      sample.transmission < 0 ||
      sample.transmission > 1 ||
      sample.exposure < 0 ||
      sample.exposure > 1 ||
      sample.demand < 0
    ) {
      throw Error("Invalid bud sample");
    }

    // Low seasonal light alone is not canopy shade. Compare the bud with
    // the light a neighbor in the open would receive this tick.
    if (availableLight > 0) {
      bud.stress =
        sample.transmission < 0.15
          ? bud.stress + 1
          : Math.max(0, bud.stress - 2);
    }
    if (bud.stress >= SHADE_DORMANCY_TICKS) {
      bud.state = "Dormant";
    }
    if (bud.stress >= SHADE_DORMANCY_TICKS * 3 && !reserve) {
      bud.state = "Dead";
    }

    // A terminal bud suppresses its lateral neighbors most on young stems.
    const suppression =
      leaders.has(parent.id) && bud.lateral
        ? 1 -
          (0.9 * settings.dominance) /
            (1 + tree.tick / 2500 + parent.order * 0.22)
        : 1;
    const age = tree.tick - parent.birthTick;
    const maturity = bud.lateral ? Math.min(1, 0.05 + age / 140) : 1;

    // A young maple invests in a leader. Once the first scaffolds emerge,
    // persistent terminals on major limbs win a greater share of each grant.
    const aboveTrunk = parent.tip.y / (settings.length * 10);
    const activation =
      bud.lateral && parent.order === 0 && aboveTrunk < 1
        ? Math.max(0.01, 1 - settings.dominance * 1.65)
        : 1;
    const vigor = branchVigor(tree, parent, bud, aboveTrunk);

    const value = living(bud)
      ? (sample.demand * suppression * vigor * maturity * activation) /
        (1 + 0.35 * parent.order)
      : 0;
    demand[parent.id - 1] += value;
    return value;
  });

  // Parents precede children, so a reverse traversal gathers all demand at the root.
  for (let i = segmentCount - 1; i > 0; i--) {
    demand[tree.segments[i].parentId - 1] += demand[i];
  }

  return { weights, totalDemand: demand[0] };
}

function distributeGrowth(
  tree: Tree,
  summary: Summary,
  settings: Settings,
  rates: SeasonalRates,
) {
  const budget = growthBudget(tree, summary, settings, rates);

  // A fully funded bud still waits through winter. Do not accumulate
  // shade stress or spend stored credit while the canopy is dormant.
  if (rates.shoots === 0) {
    return;
  }

  const { weights, totalDemand } = measureDemand(
    tree,
    summary,
    settings,
    tree.reserve,
    rates.light * settings.intensity,
  );

  const pending: { bud: Bud; axis: Vector3 }[] = [];
  summary.buds.forEach((sample, i) => {
    const bud = tree.buds[sample.id - 1];
    if (!living(bud)) {
      return;
    }

    const rate = bud.lateral ? rates.branching : rates.shoots;
    if (rate === 0) {
      return;
    }

    // Apply rates after weighting so slower autumn growth saves energy
    // instead of reallocating the same budget to fewer active shoots.
    const grant = Math.min(
      1 - bud.credit,
      (budget * weights[i] * rate) / (totalDemand || 1),
    );
    bud.credit += grant;
    tree.reserve -= grant;

    if (bud.credit >= 1 && settings.rate && bud.stress < SHADE_DORMANCY_TICKS) {
      bud.state = "Active";
      pending.push({ bud, axis: sample.axis });
    }
  });
  tree.reserve = Math.max(0, tree.reserve);

  // Commit only after all grants are known. Stable IDs settle competing claims.
  pending.sort(
    (left, right) =>
      right.bud.credit - left.bud.credit || left.bud.id - right.bud.id,
  );
  for (const { bud, axis } of pending) {
    extend(tree, bud, axis, settings);
  }
}

// Illustrative construction costs in shoot credits per m³ of added wood
// and per m² of newly opened foliage. Losing area never refunds energy.
const WOOD_COST = 1000;
const LEAF_COST = 0.2;

function fundTissues(tree: Tree, rates: SeasonalRates) {
  // Leaf fall may continue briefly after the cambium has stopped.
  if (!rates.thickening || !tree.reserve) {
    for (const leaf of tree.leaves) {
      leaf.area = Math.min(
        leaf.area,
        leaf.capacity * leafOpening(tree, leaf, rates.phase).fraction,
      );
    }
    return;
  }

  const childArea = new Float64Array(tree.segments.length);
  const radialGrowth = new Float64Array(tree.segments.length);
  const leafGrowth = new Float64Array(tree.leaves.length);
  const livingSegments = new Set(
    tree.buds.filter(living).map((bud) => bud.segmentId),
  );
  let cost = 0;

  // Work in squared radii so both volume and cost scale linearly with the
  // funded fraction. Collect all requests before spending on any one limb.
  for (let i = tree.segments.length - 1; i >= 0; i--) {
    const segment = tree.segments[i];
    const target =
      Math.sqrt(0.000009 + childArea[i]) * (segment.order === 0 ? 1.006 : 1);
    const radius =
      segment.radius +
      0.06 * rates.thickening * Math.max(0, target - segment.radius);
    radialGrowth[i] = radius ** 2 - segment.radius ** 2;
    const length = Vector3.Distance(
      segment.tip,
      segmentBase(tree.segments, segment),
    );
    cost += WOOD_COST * Math.PI * length * radialGrowth[i];

    if (segment.parentId) {
      childArea[segment.parentId - 1] += radius ** 2;
      if (livingSegments.has(segment.id)) {
        livingSegments.add(segment.parentId);
      }
    }
  }

  // Capacity is a site's potential. Only the actual blade area costs
  // energy each spring, including when a site reopens after winter.
  for (const [i, leaf] of tree.leaves.entries()) {
    const parent = tree.segments[leaf.segmentId - 1];
    const live = livingSegments.has(parent.id) && parent.radius < 0.018;
    leaf.capacity = live
      ? Math.min(FULL_LEAF_AREA, leaf.capacity + 0.0006)
      : Math.max(0, leaf.capacity - 0.0002);
    const target =
      leaf.capacity * leafOpening(tree, leaf, rates.phase).fraction;
    leafGrowth[i] = target - leaf.area;
    cost += LEAF_COST * Math.max(0, leafGrowth[i]);
  }

  const fraction = cost > tree.reserve ? tree.reserve / cost : 1;
  tree.reserve -= Math.min(tree.reserve, cost);
  for (const [i, segment] of tree.segments.entries()) {
    segment.radius = Math.sqrt(
      segment.radius ** 2 + radialGrowth[i] * fraction,
    );
  }
  for (const [i, leaf] of tree.leaves.entries()) {
    const delta = leafGrowth[i];
    leaf.area = Math.min(
      leaf.capacity,
      leaf.area + (delta > 0 ? delta * fraction : delta),
    );
  }
}

export function grow(tree: Tree, summary: Summary, settings: Settings): Tree {
  if (
    summary.runId !== tree.runId ||
    summary.revision !== tree.revision ||
    summary.tick !== tree.tick ||
    summary.income.length !== tree.segments.length
  ) {
    throw Error("Stale field revision");
  }

  // Keep the previous revision intact for render interpolation.
  const next: Tree = {
    ...tree,
    tick: tree.tick + 1,
    revision: tree.revision + 1,
    segments: tree.segments.map((v) => ({ ...v })),
    buds: tree.buds.map((v) => ({ ...v })),
    leaves: tree.leaves.map((v) => ({ ...v })),
  };

  const rates = seasonalRates(next.tick);
  distributeGrowth(next, summary, settings, rates);
  validate(next);

  return next;
}
