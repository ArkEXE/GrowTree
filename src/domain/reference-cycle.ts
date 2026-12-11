import type { CycleInput } from './cycle';
import { communityDirectSeedChance, communityHarvestMean, harvestTier } from './cycle-defaults';
import type { Item } from './model';

export function referenceCycle(item: Item | undefined, startingTrees: number) {
  if (
    !item ||
    !Number.isInteger(startingTrees) ||
    startingTrees <= 0 ||
    item.rarity === undefined ||
    item.maxFruit === undefined ||
    item.seedDrop === 'never' ||
    harvestTier(item) === 'Conflicting farmability sources'
  )
    return;

  const baseFruit = communityHarvestMean(item.maxFruit);
  const direct = communityDirectSeedChance(item.rarity);
  if (baseFruit === undefined || direct === undefined) return;
  return {
    startingTrees,
    rarity: item.rarity,
    baseFruit,
    fruit: baseFruit * 1.12,
    direct: Math.round(direct * 100) / 100,
    // Screenshot-fitted seeds per harvested block across all re-breaks.
    breakYield: item.maxFruit === 4 ? 0.386777214 : 0.3962488405,
  };
}

type ReferenceCycle = NonNullable<ReturnType<typeof referenceCycle>>;

// Reproduce the supplied Bricks screenshot without feeding its Galaxy Skin
// rates into the catalog-wide reference model or the live loadout.
export const bricksScreenshotBenchmark = {
  startingTrees: 2600,
  fruit: 4.2,
  direct: 0.33,
  breakYield: 0.402825145,
} as const;

export function referencePlan(
  reference: Pick<ReferenceCycle, 'startingTrees' | 'fruit' | 'direct' | 'breakYield'>,
) {
  let trees = reference.startingTrees;
  const retention = reference.direct + reference.fruit * reference.breakYield;
  return Array.from({ length: 10 }, (_, index) => {
    const blocks = trees * reference.fruit;
    const direct = trees * reference.direct;
    const broken = blocks * reference.breakYield;
    const total = direct + broken;
    const step = {
      cycle: index + 1,
      trees: Math.round(trees),
      blocks: Math.round(blocks),
      direct: Math.round(direct),
      broken: Math.round(broken),
      total: Math.round(total),
      retention,
    };
    trees = total;
    return step;
  });
}

export function referenceCalibration(reference: ReferenceCycle, input: CycleInput) {
  if (
    input.rarity !== reference.rarity ||
    !input.communityEquipment ||
    !input.fuel ||
    input.fuelCap !== undefined ||
    !input.harvester ||
    input.harvester === 'none' ||
    !input.dcs ||
    input.ances !== 5 ||
    input.builder !== 10 ||
    !input.bbh ||
    !input.wws ||
    input.food !== 'clover' ||
    (input.foodCap === 0 && !input.foodRemaining) ||
    !input.guild ||
    input.guildSeconds === 0
  )
    return;

  const seed = 0.25;
  return {
    fruit: reference.baseFruit,
    harvestCombined: reference.fruit - reference.baseFruit,
    direct: reference.direct,
    seed,
    // Repeated breaking yields seed / (1 - return) per harvested block.
    guildFoodReturn: 1 - seed / reference.breakYield,
  };
}
