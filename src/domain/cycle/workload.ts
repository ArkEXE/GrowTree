import type { ValidCycle } from './schema';

// Normalize probability weights around the mode to avoid underflow for large farms.
export function cappedFuel(n: number, p: number, cap = n) {
  if (!cap || !n || !p) return 0;
  if (p === 1 || cap >= n) return p === 1 ? Math.min(n, cap) : n * p;
  const mode = Math.floor((n + 1) * p);
  let total = 1,
    weighted = Math.min(mode, cap),
    weight = 1;
  for (let k = mode; k > 0; k--) {
    weight *= ((k / (n - k + 1)) * (1 - p)) / p;
    total += weight;
    weighted += weight * Math.min(k - 1, cap);
    if (weight < 1e-16) break;
  }
  weight = 1;
  for (let k = mode; k < n; k++) {
    weight *= (((n - k) / (k + 1)) * p) / (1 - p);
    total += weight;
    weighted += weight * Math.min(k + 1, cap);
    if (weight < 1e-16) break;
  }
  return weighted / total;
}
export function foodUnits(seconds: number, existing = 0) {
  const remaining = Math.max(0, seconds - existing);
  const units = remaining / 1800;
  return Math.abs(units - Math.round(units)) < 1e-12 ? Math.round(units) : Math.ceil(units);
}
export function punchEvents(blocks: number, group: number, hits: number) {
  return Math.ceil(blocks / group) * hits;
}
export function breakSeconds(i: ValidCycle) {
  if (i.bpm !== undefined) return 60 / i.bpm;
  if (i.hits !== undefined && i.pps !== undefined)
    return i.hits / (i.pps * Math.max(1, i.group * i.occupancy)) + i.overhead;
}
export function workload(
  initial: number,
  base: number,
  buffed: number,
  seconds: number,
  i: Pick<ValidCycle, 'food' | 'foodCap' | 'foodRemaining' | 'pause' | 'pauseAfter'>,
  guild?: { seconds: number; returnRate: number; withFood: number },
) {
  let pending = initial,
    total = 0,
    active = 0,
    covered = 0,
    charged = 0;
  let stock = i.foodCap ?? Infinity,
    remaining = i.food === 'none' ? 0 : i.foodRemaining;
  let pauseDone = i.pause === 0;
  const schedule: { activeAt: number; elapsedAt: number; units: number }[] = [];
  while (pending > 1e-9) {
    if (!pauseDone && active >= i.pauseAfter - 1e-9) {
      pauseDone = true;
      remaining = Math.max(0, remaining - i.pause);
    }
    const mayActivate = i.food !== 'none' && stock > 0;
    const isBuffed = i.food !== 'none' && (remaining > 0 || mayActivate);
    const elapsed = active + (pauseDone ? i.pause : 0);
    const guildRemaining = Math.max(0, (guild?.seconds ?? 0) - elapsed);
    const rate =
      guild && guildRemaining > 1e-9
        ? isBuffed
          ? guild.withFood
          : guild.returnRate
        : isBuffed
          ? buffed
          : base;
    const endOfWork = (pending / (1 - rate)) * seconds;
    const endOfPhase = Math.min(
      endOfWork,
      pauseDone ? Infinity : Math.max(0, i.pauseAfter - active),
      guildRemaining > 1e-9 ? guildRemaining : Infinity,
    );
    let segment = endOfPhase;
    if (isBuffed) {
      const available = remaining + stock * 1800;
      segment = Math.min(endOfPhase, available);
      const units = foodUnits(segment, remaining);
      if (units) {
        schedule.push({
          activeAt: active + remaining,
          elapsedAt: active + remaining + (pauseDone ? i.pause : 0),
          units,
        });
        charged += units;
        stock -= units;
      }
      remaining = Math.max(0, remaining + units * 1800 - segment);
      covered += segment;
    }
    const breaks = segment / seconds;
    total += breaks;
    active += segment;
    pending = Math.max(0, pending - breaks * (1 - rate));
  }
  return { total, active, elapsed: active + (pauseDone ? i.pause : 0), covered, charged, schedule };
}
