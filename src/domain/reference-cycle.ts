import type { CycleInput } from './cycle';
import { harvestTier } from './cycle-defaults';
import type { Item } from './model';

const baseFruitByCap = new Map([
  [4, 2.5],
  [8, 3.75],
  [12, 5],
]);

export function referenceCycle(item: Item | undefined, startingTrees: number) {
  if (
    !item ||
    !Number.isInteger(startingTrees) ||
    startingTrees <= 0 ||
    item.rarity === undefined ||
    item.rarity < 1 ||
    item.rarity >= 100 ||
    item.maxFruit === undefined ||
    item.seedDrop === 'never' ||
    harvestTier(item) === 'Conflicting farmability sources'
  )
    return;

  const baseFruit = baseFruitByCap.get(item.maxFruit);
  if (baseFruit === undefined) return;
  if (item.name === 'Bricks' && item.rarity === 3 && item.maxFruit === 12) {
    return {
      startingTrees,
      baseFruit: 3.75,
      fruit: 4.2,
      direct: 0.33,
      breakYield: 0.40282514,
      galaxySkin: true,
    };
  }
  return {
    startingTrees,
    baseFruit,
    fruit: baseFruit * 1.12,
    direct: Math.round(400 / (item.rarity + 12)) / 100,
    // Screenshot-fitted seeds per harvested block across all re-breaks.
    breakYield: item.maxFruit === 4 ? 0.386789 : 0.3962488,
    galaxySkin: false,
  };
}

type ReferenceCycle = NonNullable<ReturnType<typeof referenceCycle>>;

export function referencePlan(reference: ReferenceCycle) {
  let trees: number = reference.startingTrees;
  return Array.from({ length: 10 }, (_, index) => {
    const blocks = Math.round(trees * reference.fruit);
    const direct = Math.round(trees * reference.direct);
    const broken = Math.round(blocks * reference.breakYield);
    const total = direct + broken;
    const step = {
      cycle: index + 1,
      trees,
      blocks,
      direct,
      broken,
      total,
      retention: trees ? total / trees : undefined,
    };
    trees = total;
    return step;
  });
}

export function referenceCalibration(reference: ReferenceCycle, input: CycleInput) {
  if (
    reference.galaxySkin ||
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
