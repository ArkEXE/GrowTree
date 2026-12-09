import type { Quote, State } from '@/domain/model';

export interface PriceProvider {
  readonly name: string;
  quotes(itemIds: readonly string[]): Promise<readonly Quote[]>;
}

export function parsePrice(input: string): number | undefined {
  const line = input.trim().toUpperCase();
  const number = '(\\d+(?:\\.\\d+)?)';
  const currency = '(BGL|DL|WL)';
  const units: Record<string, number> = { WL: 1, DL: 100, BGL: 10000 };
  const ratio = line.match(new RegExp('^' + number + '\\s*/\\s*(?:' + number + '\\s*)?' + currency + '$'));
  const single = line.match(new RegExp('^' + number + '\\s*' + currency + '(?:\\s+EACH)?$'));
  const result = ratio
    ? (Number(ratio[2] ?? 1) * units[ratio[3]]) / Number(ratio[1])
    : single
      ? Number(single[1]) * units[single[2]]
      : undefined;
  return result !== undefined && Number.isFinite(result) ? result : undefined;
}
export function quoteIndex(quotes: readonly Quote[], now = Date.now()) {
  const entries = new Map<string, Quote & { stale: boolean }>();
  for (const q of quotes) {
    const key = [q.itemId, q.kind, q.side].join(':');
    const current = entries.get(key);
    if (!current || q.at >= current.at)
      entries.set(key, { ...q, stale: now - Date.parse(q.at) > 7 * 86400000 });
  }
  return (itemId: string, kind: Quote['kind'], side: Quote['side']) =>
    entries.get([itemId, kind, side].join(':'));
}
export function valuePortfolio(state: State) {
  const quote = quoteIndex(state.quotes);
  let units = 0,
    liquidUnits = 0,
    replacementUnits = 0,
    liquid = 0,
    replacement = 0,
    staleUnits = 0;
  for (const p of state.plots) {
    for (const [kind, amount] of [
      ['seed', p.seeds + p.trees],
      ['block', p.blocks],
    ] as const) {
      units += amount;
      const bid = quote(p.itemId, kind, 'bid'),
        ask = quote(p.itemId, kind, 'ask');
      if (bid) {
        liquid += amount * bid.wl;
        liquidUnits += amount;
      }
      if (ask) {
        replacement += amount * ask.wl;
        replacementUnits += amount;
      }
      if (bid?.stale || ask?.stale) staleUnits += amount;
    }
  }
  return {
    units,
    liquidUnits,
    replacementUnits,
    liquid: liquidUnits ? liquid : undefined,
    replacement: replacementUnits ? replacement : undefined,
    staleUnits,
  };
}
