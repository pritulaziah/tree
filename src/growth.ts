import {
  Vector3,
  validate,
  budHeading,
  transportFrame,
  MIN_LATERAL_SCORE,
  MAX_ATTEMPTS,
  obstructed,
  SHADE_DORMANCY_TICKS,
  lateralAgeFactor,
  variation,
  living,
  type Tree,
  type Bud,
  type Segment,
} from "./model";
import { speciesProfiles } from "./species";
import { rad, type Settings } from "./settings";
import { siblingsOverlap } from "./space";
import { TICKS_PER_YEAR } from "./time";
import type { Summary } from "./gpu/steering";
import { leafOpening, seasonalRates, type SeasonalRates } from "./phenology";

const TWIG_RADIUS = 0.003;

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

    const clearance = neighbor.radius + TWIG_RADIUS;
    if (neighbor.parentId === parent.id) {
      if (siblingsOverlap(parent.tip, tip, neighbor.tip, clearance)) {
        return true;
      }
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

    if (
      offset
        .add(shoot.scale(alongShoot))
        .subtract(branch.scale(alongBranch))
        .lengthSquared() <
      clearance ** 2
    ) {
      return true;
    }
  }
  return false;
}

// Search one heading per growing tick in two rings around the original
// bud direction. The search order is stable for a given bud and seed.
function alternateHeading(tree: Tree, bud: Bud, attempt: number) {
  const axis = bud.axis;
  const tangent = Vector3.Cross(
    axis,
    Math.abs(axis.y) < 0.9 ? Vector3.Up() : Vector3.Right(),
  ).normalize();
  const phase = variation(tree.seed, bud.id, 0, 21) * 2 * Math.PI;
  const turn =
    phase + ((attempt - 1) * Math.PI) / 2 + (attempt > 4 ? Math.PI / 4 : 0);
  const tilt = (attempt <= 4 ? 18 : 34) * rad;
  const side = tangent
    .scale(Math.cos(turn))
    .add(Vector3.Cross(axis, tangent).scale(Math.sin(turn)));
  return axis.scale(Math.cos(tilt)).add(side.scale(Math.sin(tilt)));
}

function extend(tree: Tree, source: Bud, axis: Vector3, settings: Settings) {
  const parent = tree.segments[source.segmentId - 1];
  const random = (purpose: number) =>
    variation(tree.seed, source.id, tree.tick, purpose);

  const order = parent.order + Number(source.lateral);
  const lateralScale =
    tree.species === "pine" ? 0.66 : tree.species === "birch" ? 0.72 : 1;
  const length =
    settings.length *
    (order ? lateralScale : 1) *
    (0.85 + 0.3 * random(0)) *
    Math.max(0.62, 1 - order * 0.08);

  const attempt = source.blockedAttempts ?? 0;
  const direction = attempt
    ? alternateHeading(tree, source, attempt)
    : shootDirection(tree, source, parent, axis, order);
  const tip = parent.tip.add(direction.scale(length));

  // Reject a backwards proposal before the leader's upward bias can
  // turn it into an extension along its own stem.
  const incoming = parent.tip
    .subtract(segmentBase(tree.segments, parent))
    .normalize();
  const backwards = attempt === 0 && Vector3.Dot(axis, incoming) < -0.6;
  if (backwards || intersectsWood(tree.segments, parent, tip)) {
    // Keep the paid credit. A trapped tip stops competing after the last try.
    source.blockedAttempts = attempt + 1;
    if (source.blockedAttempts >= MAX_ATTEMPTS) {
      source.state = "Dormant";
    }
    return;
  }

  source.state = "Spent";
  source.credit -= 1;

  // Opposite maple pairs alternate at right angles. Broadleaf singles
  // spiral around the stem, and pine whorls rotate between tiers.
  const turn =
    tree.species === "maple"
      ? Math.PI / 2
      : tree.species === "pine"
        ? Math.PI / 4
        : 137.5 * rad;
  const angle = parent.angle + turn + 0.19 * (random(1) - 0.5);
  const segmentId = tree.segments.length + 1;
  tree.segments.push({
    id: segmentId,
    parentId: parent.id,
    tip,
    radius: TWIG_RADIUS,
    birthTick: tree.tick,
    order,
    frame: transportFrame(parent.frame, incoming, direction),
    angle,
  });

  attachBudsAndLeaves(tree, segmentId, direction, angle, settings);
}

function shootDirection(
  tree: Tree,
  source: Bud,
  parent: Segment,
  axis: Vector3,
  order: number,
) {
  // Establish the fork at the selected angle. Subsequent internodes
  // respond to light and space. A collision may force an alternate exit.
  if (source.lateral) {
    return source.axis;
  }
  if (order === 0) {
    return axis
      .add(Vector3.Up().scale(speciesProfiles[tree.species].leaderBias))
      .normalize();
  }

  // Keep enough inertia to connect consecutive turns while letting the
  // light and free-space samples change the course of a limb.
  const direction = Vector3.Lerp(source.axis, axis, 0.52);
  if (order === 1) {
    // The first part of a scaffold spreads sideways. Release that bias
    // gradually along the limb so the tip can bend up or around a gap.
    let distance = 0;
    let segment = parent;
    while (segment.order === 1) {
      const previous = tree.segments[segment.parentId - 1];
      distance += Vector3.Distance(segment.tip, previous.tip);
      segment = previous;
    }
    direction.y *= 1 - 0.54 * Math.exp(-distance / 0.48);
  }

  // Bend only the new internode. Previously committed wood stays fixed.
  if (tree.species === "oak") {
    const sway = variation(tree.seed, source.id, parent.birthTick, 18) - 0.5;
    direction.addInPlace(parent.frame.scale(sway * 0.65));
    direction.y *= order === 1 ? 0.86 : 1.0;
  } else if (tree.species === "birch") {
    // The scaffold rises initially. Fine, unsupported shoots hang down.
    direction.y -= order === 1 ? 0.13 : 0.52;
  } else if (tree.species === "pine") {
    direction.y *= order === 1 ? 0.5 : 0.78;
  }

  // The GPU limits its proposal before the scaffold bias is applied.
  // Enforce the same cone on the actual extension of a steep bud.
  direction.normalize();
  const alignment = Vector3.Dot(source.axis, direction);
  const limit = 35 * rad;
  if (alignment < Math.cos(limit)) {
    const tangent = direction
      .subtract(source.axis.scale(alignment))
      .normalize();
    return source.axis
      .scale(Math.cos(limit))
      .add(tangent.scale(Math.sin(limit)));
  }

  return direction;
}

function attachBudsAndLeaves(
  tree: Tree,
  segmentId: number,
  direction: Vector3,
  angle: number,
  settings: Settings,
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
      departureAngle: lateral ? settings.angle : undefined,
    });
  }

  addBud(direction, false);

  const segment = tree.segments[segmentId - 1];
  const tangent = segment.frame;
  const across = Vector3.Cross(direction, tangent);
  const radial = (offset: number) =>
    tangent
      .scale(Math.cos(angle + offset))
      .add(across.scale(Math.sin(angle + offset)));
  const branchAngle = settings.angle * rad;
  function lateral(right: Vector3) {
    addBud(
      direction
        .scale(Math.cos(branchAngle))
        .add(right.scale(Math.sin(branchAngle)))
        .normalize(),
      true,
    );
  }

  const species = tree.species;
  if (species === "maple") {
    const right = radial(0);
    lateral(right.scale(-1));
    lateral(right);
  } else if (species === "pine" && segment.order === 0) {
    // Count leader nodes independently of how many side branches grew.
    let level = 0;
    for (
      let node = segment;
      node.parentId;
      node = tree.segments[node.parentId - 1]
    ) {
      level++;
    }
    if (level % 3 === 0) {
      for (let i = 0; i < 4; i++) {
        lateral(radial((i * Math.PI) / 2));
      }
    }
  } else {
    lateral(radial(0));
  }

  // A leaf site models one blade or one spray of needles. Keep maple's
  // opposite leaf order stable for seeded replays.
  const count = speciesProfiles[species].leavesPerNode;
  for (let i = 0; i < count; i++) {
    const side = species === "maple" && i === 0 ? -1 : 1;
    const offset =
      species === "maple"
        ? 0
        : (i * 2 * Math.PI) / count +
          (variation(tree.seed, segmentId, i, 17) - 0.5) * 0.46;
    const right = radial(offset);
    tree.leaves.push({
      id: tree.leaves.length + 1,
      segmentId,
      side,
      offset,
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
  parent: Segment,
  bud: Bud,
  axisLength: number,
  tree: Tree,
) {
  if (parent.order === 0) {
    // As the leader rises, more of the budget goes to the crown.
    const leaderHeight = speciesProfiles[tree.species].leaderHeight;
    const continuation = 1 / (1 + (parent.tip.y / leaderHeight) ** 4);
    if (tree.species === "pine") {
      // Finish multiple lateral shoots at each tier before it ages out.
      return bud.lateral ? 4.6 : 1.7 * continuation;
    }
    return bud.lateral ? 1.2 : continuation;
  }

  if (parent.order === 1) {
    // As a primary limb extends, gradually favor forks over its tip.
    const reach = tree.species === "maple" ? 8 : 5;
    const forkProgress = Math.max(0, Math.min(1, (axisLength - reach) / 5));
    if (tree.species === "birch" || tree.species === "pine") {
      return bud.lateral ? 1.7 + forkProgress : 1.65 - 1.2 * forkProgress;
    }
    return bud.lateral ? 0.5 + forkProgress : 2.45 - forkProgress * 2;
  }

  return bud.lateral ? (tree.species === "maple" ? 0.35 : 0.76) : 1.23;
}

// Follow continuations of the same order. A fork has its own apex, even
// if it happens to pass very close to the leader in world space.
function traceAxes(tree: Tree) {
  const roots = new Uint32Array(tree.segments.length);
  const lengths = new Uint32Array(roots.length);
  const distances = new Float64Array(roots.length).fill(Infinity);
  for (const [i, segment] of tree.segments.entries()) {
    const parent = tree.segments[segment.parentId - 1];
    const continuation = parent?.order === segment.order;
    roots[i] = continuation ? roots[parent.id - 1] : i;
    lengths[i] = continuation ? lengths[parent.id - 1] + 1 : 1;
  }

  for (const bud of tree.buds) {
    if (!bud.lateral && bud.state === "Active") {
      distances[bud.segmentId - 1] = 0;
    }
  }

  for (let i = roots.length - 1; i > 0; i--) {
    if (roots[i] !== i) {
      const segment = tree.segments[i];
      const parent = tree.segments[segment.parentId - 1];
      distances[parent.id - 1] =
        distances[i] + Vector3.Distance(parent.tip, segment.tip);
    }
  }
  return { roots, distances, lengths };
}

function updateStress(tree: Tree, summary: Summary, availableLight: number) {
  for (const sample of summary.buds) {
    const bud = tree.buds[sample.id - 1];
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

    // Low seasonal light alone is not canopy shade.
    if (availableLight > 0) {
      bud.stress =
        sample.transmission < 0.15
          ? bud.stress + 1
          : Math.max(0, bud.stress - 2);
    }
    if (bud.stress >= SHADE_DORMANCY_TICKS * 3 && !tree.reserve) {
      bud.state = "Dead";
    } else if (bud.stress >= SHADE_DORMANCY_TICKS) {
      bud.state = "Dormant";
    } else if (!bud.lateral && !obstructed(bud)) {
      bud.state = "Active";
    }
  }
}

function measureDemand(
  tree: Tree,
  summary: Summary,
  settings: Settings,
  rates: SeasonalRates,
  budget: number,
) {
  updateStress(tree, summary, rates.light * settings.intensity);
  const { roots, distances, lengths } = traceAxes(tree);
  const weights = new Float64Array(summary.buds.length);
  const candidates = new Map<
    number,
    { bud: Bud; score: number; weight: number; index: number }
  >();
  const years = tree.tick / TICKS_PER_YEAR;
  // Young leaders gradually become able to support side shoots.
  const maturity =
    years ** 3 / (years ** 3 + speciesProfiles[tree.species].branchingAge ** 3);

  for (const [index, sample] of summary.buds.entries()) {
    const bud = tree.buds[sample.id - 1];
    if (!living(bud) || obstructed(bud) || bud.stress >= SHADE_DORMANCY_TICKS) {
      continue;
    }
    const i = bud.segmentId - 1;
    const parent = tree.segments[i];
    const weight =
      (sample.demand * branchVigor(parent, bud, lengths[i], tree)) /
      (1 + 0.35 * parent.order);
    if (!bud.lateral) {
      weights[index] = bud.credit < 1 ? weight : 0;
      continue;
    }
    if (!rates.branching || !sample.exposure) {
      continue;
    }

    // The apex inhibits nearby buds most. A dormant or lost apex sends
    // no signal, and distance is measured along the stem in metres.
    const influence =
      Math.exp(-distances[i] / 0.6) / (1 + years * 0.03 + parent.order * 0.22);
    const release = 1 - 0.9 * settings.dominance * influence;
    const axis = roots[i];
    if (bud.credit === 1) {
      // A blocked shoot can retry without asking for another grant.
      bud.state = "Active";
      continue;
    }

    // A bud needs time to develop. Older sites gradually lose priority.
    // Small, stable variation breaks ties between equally lit opposite buds.
    const age = (tree.tick - parent.birthTick) / TICKS_PER_YEAR;
    const readiness = (1 - Math.exp(-3 * age)) * lateralAgeFactor(age);
    const vigor = 0.9 + 0.2 * variation(tree.seed, bud.id, parent.birthTick, 7);
    const score =
      maturity *
      readiness *
      release *
      sample.transmission *
      sample.demand *
      vigor;
    // A recovering bud competes in the same round as ongoing work.
    // Finish the largest investment first, keeping the other's credit.
    bud.state = "Dormant";
    if (!bud.credit && score <= MIN_LATERAL_SCORE) {
      continue;
    }
    const best = candidates.get(axis);
    if (
      !best ||
      bud.credit > best.bud.credit ||
      (bud.credit === best.bud.credit && score > best.score)
    ) {
      candidates.set(axis, { bud, score, weight: weight * release, index });
    }
  }

  if (budget > 0) {
    for (const candidate of candidates.values()) {
      candidate.bud.state = "Active";
      weights[candidate.index] = candidate.weight;
    }
  }

  return {
    weights,
    totalDemand: weights.reduce((sum, value) => sum + value, 0),
  };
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
    rates,
    budget,
  );

  const pending: { bud: Bud; axis: Vector3 }[] = [];
  summary.buds.forEach((sample, i) => {
    const bud = tree.buds[sample.id - 1];
    if (bud.state !== "Active") {
      return;
    }

    const rate = bud.lateral ? rates.branching : rates.shoots;
    if (rate === 0 || (bud.lateral && !sample.exposure)) {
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

    if (bud.credit >= 1 && settings.rate) {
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

// One reference shoot carries two 120 cm² blades on 10 cm of wood.
// The weights are visual calibration parameters. Supported wood retains
// most of its load when the leaves fall, and existing wood never shrinks.
const WOOD_LOAD_PER_METRE = 0.65 / 0.1;
const LEAF_LOAD_PER_SQUARE_METRE = 0.35 / 0.024;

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

  // Start with the open area paid for on the last tick. Counting future
  // capacity would let unfunded leaves thicken their own support.
  const profile = speciesProfiles[tree.species];
  const load = new Float64Array(tree.segments.length);
  for (const leaf of tree.leaves) {
    load[leaf.segmentId - 1] += leaf.area * LEAF_LOAD_PER_SQUARE_METRE;
  }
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
    const length = Vector3.Distance(
      segment.tip,
      segmentBase(tree.segments, segment),
    );
    load[i] += length * WOOD_LOAD_PER_METRE;

    // Only the local cambium responds gradually. The lower stem needs
    // extra support, which fades over the first 0.6 m of trunk height.
    const taper =
      segment.order === 0 ? 1 + 0.2 * Math.exp(-segment.tip.y / 0.6) : 1;
    const target = TWIG_RADIUS * Math.sqrt(load[i]) * taper * profile.support;
    const radius =
      segment.radius +
      0.06 * rates.thickening * Math.max(0, target - segment.radius);
    radialGrowth[i] = radius ** 2 - segment.radius ** 2;
    cost += WOOD_COST * Math.PI * length * radialGrowth[i];

    if (segment.parentId) {
      load[segment.parentId - 1] += load[i];
      if (livingSegments.has(segment.id)) {
        livingSegments.add(segment.parentId);
      }
    }
  }

  // Capacity is a site's potential. Only the actual blade area costs
  // energy each spring, including when a site reopens after winter.
  for (const [i, leaf] of tree.leaves.entries()) {
    const parent = tree.segments[leaf.segmentId - 1];
    // Needle tufts persist across winters on fine wood. As a shoot
    // thickens its old needles recede, leaving the scaffold exposed.
    const limit = tree.species === "pine" ? 0.012 : 0.018;
    const live = livingSegments.has(parent.id) && parent.radius < limit;
    leaf.capacity = live
      ? Math.min(profile.leafArea, leaf.capacity + 0.0006)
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
    buds: tree.buds.map((bud) => {
      const axis = budHeading(tree, bud, settings.angle);
      if (axis === bud.axis) {
        return { ...bud };
      }
      return { ...bud, axis, departureAngle: settings.angle };
    }),
    leaves: tree.leaves.map((v) => ({ ...v })),
  };

  const rates = seasonalRates(next.tick);
  distributeGrowth(next, summary, settings, rates);
  validate(next);

  return next;
}
