'use client';
import { useMemo, useState } from 'react';
import {
  project,
  reinvest,
  effects,
  ancestralRates,
  cycleSchema,
  mechanicsVersion,
  type CycleInput,
} from '@/domain/cycle';
import { profileInputs, type State } from '@/domain/model';
import {
  communityRatesSource,
  farmingGuide,
  plotCycleDefaults,
  resolveCycleDraft,
  type CycleDraft,
} from '@/domain/cycle/defaults';
import { quoteIndex } from '@/domain/prices';
import {
  bricksScreenshotBenchmark,
  referenceCalibration,
  referenceCycle,
  referencePlan,
} from '@/domain/cycle/reference';
import { download, fmt, ItemPicker, Metric } from '@/shared/ui';
import { EquipmentIcon } from '@/shared/equipment-icon';

import type { SaveWorkspace } from '@/storage/browser-store';
import { cyclePrices, defaults, groups, resultRows, synthetic, toggles } from './fields';

const neutral = cycleSchema.parse({ trees: 0, target: 0, capacity: 0 });

export function Simulator({
  state,
  save,
  initialPlotIds = [],
  initialItemId,
}: {
  state: State;
  save: SaveWorkspace;
  initialPlotIds?: readonly string[];
  initialItemId?: string;
}) {
  const [initialPlots] = useState(() => plotCycleDefaults(state, initialPlotIds));
  const first = initialPlots?.lead;
  const [ids, setIds] = useState(initialPlots?.ids ?? []);
  const [itemId, setItem] = useState(first?.itemId ?? initialItemId ?? state.items[0]?.id ?? '');
  const [input, setInput] = useState<CycleDraft>(
    initialPlots
      ? {
          ...defaults,
          ...profileInputs(
            state.profiles.find((p) => p.id === initialPlots.lead.profileId),
            initialPlots.lead.itemId,
          ),
          trees: initialPlots.trees,
        }
      : defaults,
  );
  const [demo, setDemo] = useState(false);
  const [community, setCommunity] = useState(true);
  const [preset, setPreset] = useState('');
  const [cycles, setCycles] = useState(1);
  const [strategy, setStrategy] = useState('fixed');
  const [compareConsumables, setCompareConsumables] = useState(false);
  const [referenceItemId, setReferenceItemId] = useState<string>();
  const [showBricksBenchmark, setShowBricksBenchmark] = useState(false);
  const item = state.items.find((x) => x.id === itemId);
  const price = useMemo(() => quoteIndex(state.quotes), [state.quotes]);
  const plots = useMemo(() => plotCycleDefaults(state, ids), [state, ids]);
  function change(key: keyof CycleInput, value: unknown) {
    if (
      key === 'fruit' ||
      key === 'harvestCombined' ||
      key === 'direct' ||
      key === 'seed' ||
      key === 'guildFoodReturn'
    )
      setReferenceItemId(undefined);
    setInput((s) => ({ ...s, [key]: value }));
  }
  function loadPlots(selected: string[]) {
    setReferenceItemId(undefined);
    const picked = plotCycleDefaults(state, selected);
    if (!picked) {
      setIds([]);
      return;
    }
    const { lead } = picked;
    const profile = state.profiles.find((p) => p.id === lead.profileId);
    setDemo(false);
    setIds(picked.ids);
    setItem(lead.itemId);
    setInput({ ...defaults, ...profileInputs(profile, lead.itemId), trees: picked.trees });
  }
  const lookupNames = [
    item && item.name + ' Seed',
    item && item.name + ' Seed',
    item?.name,
    'Fuel Pack',
    input.food === 'song' ? 'Songpyeon' : input.food === 'clover' ? 'Lucky Clover' : undefined,
  ];
  const stored = useMemo(
    () =>
      [
        price(itemId, 'seed', 'bid'),
        price(itemId, 'seed', 'ask'),
        price(itemId, 'block', 'bid'),
        price('fuel', 'consumable', 'ask'),
        price(input.food ?? 'none', 'consumable', 'ask'),
      ] as const,
    [price, itemId, input.food],
  );
  const automatic = useMemo(
    () =>
      resolveCycleDraft(input, {
        item: demo ? undefined : item,
        plots: demo ? undefined : plots,
        community: !demo && community,
        quotes: demo
          ? undefined
          : {
              seedBid: stored[0]?.wl,
              seedAsk: stored[1]?.wl,
              blockBid: stored[2]?.wl,
              fuelAsk: stored[3]?.wl,
              foodAsk: stored[4]?.wl,
            },
      }),
    [input, demo, item, stored, plots, community],
  );
  const reference = useMemo(() => referenceCycle(item, automatic.input.trees), [item, automatic.input.trees]);
  const bricksBenchmark = item?.name === 'Bricks' && showBricksBenchmark;
  const comparisonReference = bricksBenchmark ? bricksScreenshotBenchmark : reference;
  const referenceSelected = !demo && referenceItemId === itemId;
  const calibration = !demo && reference ? referenceCalibration(reference, automatic.input) : undefined;
  const referenceApplied = referenceSelected && calibration !== undefined;
  const data = useMemo(() => {
    const rates =
      referenceSelected && reference ? referenceCalibration(reference, automatic.input) : undefined;
    return rates ? { ...automatic.input, ...rates } : automatic.input;
  }, [automatic.input, reference, referenceSelected]);
  const computed = useMemo(() => {
    try {
      return { result: project(data), error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Invalid cycle inputs' };
    }
  }, [data]);
  const baseline = useMemo(() => {
    try {
      return project({
        ...automatic.input,
        harvester: 'none',
        fuel: false,
        dcs: false,
        harvestCombined: undefined,
        farmer: 0,
        builder: 0,
        ances: undefined,
        bbh: false,
        wws: false,
        rabbit: false,
        guild: false,
        breakOverride: undefined,
        food: 'none',
        foodRemaining: 0,
      });
    } catch {
      return undefined;
    }
  }, [automatic.input]);
  const r = computed.result;
  const missingYieldInputs =
    r && r.net === undefined
      ? [
          data.trees > 0 && data.rarity === undefined && data.direct === undefined
            ? 'rarity or direct seed chance'
            : '',
          data.trees > 0 && data.fruit === undefined ? 'mean blocks per tree' : '',
          data.trees > 0 && data.rarity !== undefined && data.direct === undefined
            ? 'direct seed chance'
            : '',
          r.initial !== 0 && data.seed === undefined ? 'seed chance per break' : '',
          r.initial !== 0 && data.returnRate === undefined && data.breakOverride === undefined
            ? 'block return per break'
            : '',
        ].filter(Boolean)
      : [];
  const reinvested = useMemo(() => {
    if (strategy !== 'reinvest' || !r) return;
    try {
      return reinvest(data, cycles);
    } catch {
      return;
    }
  }, [data, cycles, r, strategy]);
  const alternatives = useMemo(() => {
    if (!compareConsumables) return [];
    const options = [
      { name: 'No Lucky! food', inputs: { ...automatic.input, food: 'none' as const } },
      {
        name: 'Songpyeon',
        inputs: {
          ...automatic.input,
          food: 'song' as const,
          foodAsk: input.food === 'song' ? data.foodAsk : price('song', 'consumable', 'ask')?.wl,
        },
      },
      {
        name: 'Lucky Clover',
        inputs: {
          ...automatic.input,
          food: 'clover' as const,
          foodAsk: input.food === 'clover' ? data.foodAsk : price('clover', 'consumable', 'ask')?.wl,
        },
      },
      { name: 'Fuel Packs off', inputs: { ...automatic.input, fuel: false, harvestCombined: undefined } },
      { name: 'Fuel Packs on', inputs: { ...automatic.input, fuel: true, harvestCombined: undefined } },
    ];
    return options
      .map((option) => {
        try {
          const rates =
            referenceSelected && reference ? referenceCalibration(reference, option.inputs) : undefined;
          return { name: option.name, result: project({ ...option.inputs, ...rates }), error: '' };
        } catch (error) {
          return {
            name: option.name,
            error: error instanceof Error ? error.message : 'Unsupported comparison',
          };
        }
      })
      .sort((a, b) => (b.result?.profit ?? -Infinity) - (a.result?.profit ?? -Infinity));
  }, [compareConsumables, automatic.input, data.foodAsk, input.food, price, reference, referenceSelected]);
  function snapshot() {
    return {
      itemId: demo ? null : itemId,
      plotIds: ids,
      synthetic: demo,
      mechanicsVersion,
      referenceApplied,
      inputs: data,
      estimatedFields: automatic.estimatedFields,
      estimateSource: automatic.estimatedFields.length ? communityRatesSource : undefined,
      quotes: stored,
      result: r,
    };
  }
  return (
    <div className="stack">
      <div className="actions">
        <button
          className="btn"
          onClick={() => {
            setInput(synthetic);
            setReferenceItemId(undefined);
            setDemo(true);
            setIds([]);
          }}
        >
          Load synthetic fixture
        </button>
        <button
          className="btn"
          onClick={() => {
            setInput(defaults);
            setReferenceItemId(undefined);
            setDemo(false);
            setIds([]);
          }}
        >
          Reset
        </button>
        <button
          className="btn"
          disabled={!r}
          onClick={() => download('growtree-cycle.json', JSON.stringify(snapshot(), null, 2))}
        >
          Export report
        </button>
      </div>
      {demo && <div className="notice">Synthetic fixture · 2,450 trees with hypothetical drop rates.</div>}
      <div className="split">
        <div className="stack">
          <section className="panel stack">
            <h2>Item & loadout</h2>
            <ItemPicker
              items={state.items}
              value={itemId}
              onChange={(id) => {
                setReferenceItemId(undefined);
                setItem(id);
                setIds([]);
                setDemo(false);
                setInput((previous) => ({ ...defaults, trees: previous.trees }));
              }}
            />
            <label>
              Planted trees
              <input
                type="number"
                min="0"
                max="1000000"
                step="1"
                value={input.trees}
                onChange={(e) => change('trees', e.target.value === '' ? 0 : e.target.valueAsNumber)}
              />
            </label>
            {!demo && (
              <div className="stack">
                <p>
                  {automatic.tier} · Rarity {fmt(data.rarity)} · {fmt(data.hits)} effective hits ·{' '}
                  {automatic.maxFruit === undefined
                    ? 'Harvest maximum unknown'
                    : 'Up to ' + automatic.maxFruit + ' blocks per tree before buffs'}
                  . {item?.itemPage && <a href={item.itemPage}>{item.name} wiki page</a>}
                </p>
                <small>
                  {item?.fruitSource ? (
                    <a href={item.fruitSource}>Evidence for {item.name}’s harvest maximum</a>
                  ) : (
                    <a href={item?.farmabilitySource ?? farmingGuide}>Farmability guide</a>
                  )}
                </small>
                {(item?.raritySource ||
                  item?.mechanicsSource ||
                  (automatic.usesBlockSource && item?.blockSource)) && (
                  <small>
                    {item.raritySource && <a href={item.raritySource}>Rarity index</a>}{' '}
                    {item.mechanicsSource && <a href={item.mechanicsSource}>Item mechanics</a>}{' '}
                    {automatic.usesBlockSource && item.blockSource && (
                      <a href={item.blockSource}>Block classification used for the break estimate</a>
                    )}
                  </small>
                )}
                {automatic.maxFruit !== undefined &&
                  automatic.tier !== 'Conflicting farmability sources' &&
                  input.trees > 0 && (
                    <p>
                      Base harvest range {fmt(input.trees)}–{fmt(input.trees * automatic.maxFruit)} blocks
                      before gear.
                    </p>
                  )}
                <p>
                  Replant {fmt(data.target)} trees · Capacity {fmt(data.capacity)} · {fmt(data.loose)} loose
                  blocks in the break pool.
                </p>
                {plots?.mixedProfiles && (
                  <p>
                    The selected plots have different loadouts. This plan uses the first plot’s loadout for
                    the combined session.
                  </p>
                )}
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={community}
                    onChange={(e) => setCommunity(e.target.checked)}
                  />
                  Use community planning estimates when available
                </label>
                {!!automatic.estimatedFields.length && (
                  <small>
                    Community estimates used for {automatic.estimatedFields.join(', ')}.{' '}
                    <a href={communityRatesSource}>Model source</a>
                  </small>
                )}
                {automatic.estimatedFields.includes('rarity-based direct seed chance') &&
                  data.direct !== undefined && (
                    <small>
                      Estimated direct harvest seed chance at this rarity is {fmt(data.direct * 100)}%.
                    </small>
                  )}
              </div>
            )}
            {!!state.plots.length && (
              <label>
                Load plots for the same item (Ctrl or Shift to select several)
                <select
                  multiple
                  value={ids}
                  onChange={(e) => loadPlots([...e.target.selectedOptions].map((o) => o.value))}
                >
                  {state.plots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {state.worlds.find((w) => w.id === p.worldId)?.name} ·{' '}
                      {state.items.find((i) => i.id === p.itemId)?.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="form-grid">
              <label>
                Saved loadout
                <select
                  value=""
                  onChange={(e) => {
                    const p = state.profiles.find((x) => x.id === e.target.value);
                    if (p)
                      setInput((s) => ({
                        ...defaults,
                        trees: s.trees,
                        target: s.target,
                        capacity: s.capacity,
                        ...profileInputs(p, itemId),
                      }));
                    setReferenceItemId(undefined);
                  }}
                >
                  <option value="">Choose preset</option>
                  {state.profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Preset name
                <input value={preset} onChange={(e) => setPreset(e.target.value)} />
              </label>
            </div>
            <div className="actions">
              <button
                className="btn"
                disabled={!preset.trim() || !r || demo}
                onClick={() => {
                  const existing = state.profiles.find(
                    (p) => p.name.toLowerCase() === preset.trim().toLowerCase(),
                  );
                  const excluded = new Set([
                    'trees',
                    'target',
                    'capacity',
                    'loose',
                    'rarity',
                    'sell',
                    'keep',
                    'initialBreakLimit',
                    'growSeconds',
                  ]);
                  const inputs = Object.fromEntries(
                    Object.entries(input).filter(([key, value]) => !excluded.has(key) && value !== undefined),
                  );
                  void save(
                    {
                      ...state,
                      profiles: [
                        ...state.profiles.filter((p) => p.id !== existing?.id),
                        {
                          id: existing?.id ?? crypto.randomUUID(),
                          name: preset.trim(),
                          calibrationItemId: itemId,
                          inputs,
                        },
                      ],
                    },
                    'Loadout saved.',
                  );
                }}
              >
                Save loadout
              </button>
              <button
                className="btn"
                disabled={!r}
                onClick={() => {
                  if (!r) return;
                  const scenario = {
                    id: crypto.randomUUID(),
                    name: preset.trim() || 'Scenario ' + (state.scenarios.length + 1),
                    at: new Date().toISOString(),
                    snapshot: JSON.stringify(snapshot()),
                    profit: r.profit,
                    retention: r.retention,
                    activeTotal: r.activeTotal,
                  };
                  void save(
                    { ...state, scenarios: [...state.scenarios, scenario] },
                    'Scenario snapshot saved.',
                  );
                }}
              >
                Save scenario
              </button>
            </div>
            <div className="form-grid">
              <label>
                Harvester
                <span className="picker-select">
                  {input.harvester && input.harvester !== 'none' && (
                    <EquipmentIcon id={input.harvester} decorative />
                  )}
                  <select
                    value={input.harvester ?? 'none'}
                    onChange={(e) => change('harvester', e.target.value)}
                  >
                    <option value="none">None</option>
                    <option value="harvester">Harvester</option>
                    <option value="sorrows">Harvester Of Sorrows</option>
                  </select>
                </span>
              </label>
              <label>
                Breaking tool
                <span className="picker-select">
                  {input.tool !== 'other' && <EquipmentIcon id={input.tool ?? 'fist'} decorative />}
                  <select value={input.tool ?? 'fist'} onChange={(e) => change('tool', e.target.value)}>
                    <option value="fist">Bare fist</option>
                    <option value="pickaxe">Pickaxe</option>
                    <option value="rayman">Rayman’s Fist</option>
                    <option value="other">Other calibrated tool</option>
                  </select>
                </span>
              </label>
              <label>
                Lucky! consumable
                <span className="picker-select">
                  {input.food && input.food !== 'none' && <EquipmentIcon id={input.food} decorative />}
                  <select
                    value={input.food ?? 'none'}
                    onChange={(e) => {
                      const food = e.target.value as CycleInput['food'];
                      setInput((previous) => ({
                        ...previous,
                        food,
                        foodAsk: undefined,
                        foodOwned: undefined,
                      }));
                    }}
                  >
                    <option value="none">None</option>
                    <option value="song">Songpyeon</option>
                    <option value="clover">Lucky Clover</option>
                  </select>
                </span>
              </label>
              <label>
                Blue Ancestral
                <span className="picker-select">
                  <EquipmentIcon id="ances" decorative />
                  <select
                    value={input.ances === undefined ? '' : Math.max(1, input.ances)}
                    onChange={(e) =>
                      change('ances', e.target.value === '' ? undefined : Number(e.target.value))
                    }
                  >
                    <option value="">Off</option>
                    {ancestralRates.slice(1).map((rate, index) => {
                      const level = index + 1;
                      return (
                        <option key={level} value={level}>
                          {level === 1 ? 'Base (level 1)' : 'Level ' + level} · {fmt(rate * 100)}%
                        </option>
                      );
                    })}
                  </select>
                </span>
              </label>
              {toggles.map(([key, label]) => (
                <label key={key} className="inline">
                  <input
                    type="checkbox"
                    checked={!!input[key]}
                    onChange={(e) => change(key, e.target.checked)}
                  />
                  <EquipmentIcon id={key} decorative />
                  {label}
                </label>
              ))}
              {(['farmer', 'builder'] as const).map((role) => (
                <label key={role}>
                  {role === 'farmer' ? 'Farmer role' : 'Builder role'}
                  <span className="picker-select">
                    <EquipmentIcon id={role} decorative />
                    <select value={input[role] ?? 0} onChange={(e) => change(role, Number(e.target.value))}>
                      {Array.from({ length: 11 }, (_, level) => (
                        <option value={level} key={level}>
                          {level === 0 ? 'Off' : 'Level ' + level}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              ))}
            </div>
            {input.ances !== undefined && (
              <p>
                Ancestral Tesseract of Dimensions. You can refine its bonus with a measured eligible share or
                combined recovery rate.
              </p>
            )}
            <details>
              <summary>Equipment sources</summary>
              <div className="stack">
                {effects.map((effect) => (
                  <div key={effect.id} className="inline">
                    <EquipmentIcon id={effect.id} decorative />
                    <a href={effect.source}>{effect.label}</a>
                    <small>
                      {effect.stage} · {effect.status}
                    </small>
                  </div>
                ))}
              </div>
              <small>Growtopia equipment artwork © Ubisoft. Sprites sourced from Growtopia Wiki.</small>
            </details>
          </section>
          {groups.map((group, index) => (
            <details key={group.title} className="panel">
              <summary>{group.title}</summary>
              {index === 1 && (
                <p>
                  By default, break all available blocks. Enter overrides to reserve blocks or refine
                  recovery.
                </p>
              )}
              {index === 2 && (
                <p>
                  Breaking time uses effective hits and punches per second. Measured blocks per minute takes
                  precedence.
                </p>
              )}
              <div className="form-grid">
                {group.fields.map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={typeof input[key] === 'number' ? input[key] : ''}
                      placeholder={
                        typeof (data[key] ?? neutral[key]) === 'number'
                          ? String(data[key] ?? neutral[key])
                          : key === 'fuelCap' || key === 'foodCap' || key === 'initialBreakLimit'
                            ? 'Automatic'
                            : 'Unknown'
                      }
                      onChange={(e) =>
                        change(key, e.target.value === '' ? undefined : e.target.valueAsNumber)
                      }
                    />
                  </label>
                ))}
              </div>
              {index === 3 && (
                <p>Enter your share of the guild potion cost, or enter zero if the guild covers it.</p>
              )}
            </details>
          ))}
        </div>
        <section className="panel stack">
          <h2>Cycle projection</h2>
          {computed.error && (
            <div className="notice error" role="alert">
              {computed.error}
            </div>
          )}
          {r && (
            <>
              {missingYieldInputs.length > 0 && (
                <p className="notice">
                  Seed projection needs {missingYieldInputs.join(', ')}. Enter measured values in Harvest and
                  capacity overrides or Block allocation &amp; break calibration.
                </p>
              )}
              {r.partial && (
                <p className="notice">
                  Partial estimate. The results include supported effects and omit unresolved gear and buff
                  bonuses. Net profit requires prices and any applicable timed consumable costs.
                </p>
              )}
              {r.modeledEquipment && (
                <p className="notice">Community equipment estimate. See the assumptions below the results.</p>
              )}
              {referenceApplied && <p className="notice">Reference rates are active for this loadout.</p>}
              <div className="metrics">
                <Metric label="Net seeds" value={fmt(r.net)} />
                <Metric label="Net profit · WL" value={fmt(r.profit)} />
                <Metric
                  label="Retention"
                  value={r.retention === undefined ? 'Unknown' : fmt(r.retention * 100) + '%'}
                />
              </div>
              {data.target > 0 && (
                <p>
                  Replant target coverage · No gear{' '}
                  {baseline?.retention === undefined ? 'unknown' : fmt(baseline.retention * 100) + '%'} ·
                  Current loadout {r.retention === undefined ? 'unknown' : fmt(r.retention * 100) + '%'}.
                  {r.retention !== undefined &&
                    (r.retention >= 1
                      ? ' The current loadout is projected to cover the target.'
                      : ' The current loadout is projected to need extra seeds.')}
                </p>
              )}
              {automatic.assumedPunchRate && !demo && (
                <p>
                  Breaking time assumes {data.pps} punches per second
                  {data.tool === 'rayman' ? ' with uncharged hits and the selected group size' : ''}. Change
                  the rate or enter measured throughput under Breaking tool &amp; session timing.
                </p>
              )}
              {!demo && (
                <details open={r.net !== undefined && r.missingPrices.length > 0}>
                  <summary>WL prices{r.missingPrices.length > 0 ? ' · missing quotes' : ''}</summary>
                  {r.missingPrices.length > 0 && (
                    <p>Needed for net WL profit: {r.missingPrices.join(', ')}.</p>
                  )}
                  <p>
                    Enter Fuel Packs per WL and other prices in WL per unit. Use 0 if fuel is free. Blank
                    fields use saved Market quotes.{' '}
                    <a href="https://gtprices.com/" target="_blank" rel="noreferrer">
                      Look up trade offers on GTPrices
                    </a>
                    .
                  </p>
                  <div className="form-grid">
                    {cyclePrices.map(([key, label], index) => {
                      const quote = stored[index];
                      const lookupName = lookupNames[index];
                      const fuel = key === 'fuelAsk';
                      const entered = input[key];
                      const display = (value: number) =>
                        fuel && value > 0 ? Number((1 / value).toPrecision(12)) : value;
                      return (
                        <label key={key}>
                          {label}
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={entered === undefined ? '' : display(entered)}
                            placeholder={
                              quote ? String(display(quote.wl)) : fuel ? 'Packs per WL' : 'WL per unit'
                            }
                            onChange={(e) => {
                              const amount = e.target.valueAsNumber;
                              change(
                                key,
                                e.target.value === '' ? undefined : fuel && amount > 0 ? 1 / amount : amount,
                              );
                            }}
                          />
                          {input[key] === undefined && quote && (
                            <small>
                              {quote.source} · {quote.at.slice(0, 10)}
                              {quote.stale ? ' · Stale' : ''}
                            </small>
                          )}
                          {lookupName && (
                            <a
                              href={'https://gtprices.com/item/' + encodeURIComponent(lookupName)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {lookupName} offers
                            </a>
                          )}
                        </label>
                      );
                    })}
                    {input.guild && (
                      <label>
                        Your share of guild potion cost
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={input.guildCost ?? ''}
                          placeholder="0 if guild-funded"
                          onChange={(e) =>
                            change('guildCost', e.target.value === '' ? undefined : e.target.valueAsNumber)
                          }
                        />
                      </label>
                    )}
                  </div>
                </details>
              )}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Output</th>
                      <th>Current</th>
                      <th>No gear</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultRows.map(([key, label, factor = 1]) => {
                      const current = r[key],
                        noGear = baseline?.[key];
                      return (
                        <tr key={key}>
                          <td>{label}</td>
                          <td>{fmt(typeof current === 'number' ? current * factor : undefined)}</td>
                          <td>{fmt(typeof noGear === 'number' ? noGear * factor : undefined)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!!r.warnings.length && (
                <ul className="muted">
                  {r.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              {!!r.schedule.length && (
                <details>
                  <summary>Lucky! activation schedule</summary>
                  {r.schedule.map((s, i) => (
                    <p key={i}>
                      {fmt(s.elapsedAt / 60)} elapsed minutes · {s.units} activation(s), repeating every 30
                      minutes when continuously needed
                    </p>
                  ))}
                </details>
              )}
              {!demo && comparisonReference && (
                <details>
                  <summary>{item?.name} reference calculator</summary>
                  <p>
                    Estimates based on the screenshot harvest tiers and fitted break rates. The comparison
                    starts at {fmt(comparisonReference.startingTrees)} trees and assumes 10 cycles of full
                    reinvestment with continuous Clover and guild coverage and no capacity limit. Counts are
                    rounded for display, so the displayed parts can differ from the displayed total.
                  </p>
                  {item?.name === 'Bricks' && (
                    <label>
                      <input
                        type="checkbox"
                        checked={showBricksBenchmark}
                        onChange={(e) => setShowBricksBenchmark(e.target.checked)}
                      />
                      Show the Bricks screenshot benchmark
                    </label>
                  )}
                  {bricksBenchmark && (
                    <p>
                      This benchmark includes Galaxy Skin. It uses the observed Bricks harvest average of 4.2
                      blocks per tree. Galaxy Skin is unavailable in the main loadout, so these fitted rates
                      are shown in this comparison only.
                    </p>
                  )}
                  {(calibration || referenceSelected) && (
                    <label>
                      <input
                        type="checkbox"
                        checked={referenceSelected}
                        onChange={(e) => setReferenceItemId(e.target.checked ? itemId : undefined)}
                      />{' '}
                      Use reference rates in this projection
                      <small>
                        {calibration
                          ? 'Your capacity and buff timing still apply.'
                          : 'Paused because the current loadout differs from the benchmark.'}
                      </small>
                    </label>
                  )}
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Cycle</th>
                          <th>Trees</th>
                          <th>Blocks</th>
                          <th>Harvest seeds</th>
                          <th>Break seeds</th>
                          <th>Total seeds</th>
                          <th>Retention</th>
                        </tr>
                      </thead>
                      <tbody>
                        {referencePlan(comparisonReference).map((step) => (
                          <tr key={step.cycle}>
                            <td>{step.cycle}</td>
                            <td>{fmt(step.trees)}</td>
                            <td>{fmt(step.blocks)}</td>
                            <td>{fmt(step.direct)}</td>
                            <td>{fmt(step.broken)}</td>
                            <td>{fmt(step.total)}</td>
                            <td>{fmt(step.retention * 100)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
              <div className="form-grid">
                <label>
                  Cycle plan
                  <select value={strategy} onChange={(e) => setStrategy(e.target.value)}>
                    <option value="fixed">Fixed replant target</option>
                    <option value="reinvest">Reinvest up to capacity</option>
                  </select>
                </label>
                <label>
                  Cycles
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={cycles}
                    onChange={(e) =>
                      setCycles(Math.max(1, Math.min(365, Math.floor(Number(e.target.value)))))
                    }
                  />
                </label>
              </div>
              {strategy === 'fixed' ? (
                <p>
                  {cycles} repeated cycles after selling surplus or buying deficits each cycle ·{' '}
                  {fmt(r.net === undefined ? undefined : r.net * cycles)} net seeds ·{' '}
                  {fmt(r.profit === undefined ? undefined : r.profit * cycles)} WL. Consumable availability
                  resets each cycle.
                </p>
              ) : reinvested?.steps.length ? (
                <details>
                  <summary>
                    {fmt(reinvested.steps.at(-1)?.next)} trees after cycle {reinvested.steps.length}
                  </summary>
                  <p>
                    Expected seed accounting with whole replant quantities. Loose seed surplus carries over.
                    Throughput and consumable assumptions reset each cycle.{' '}
                    {reinvested.incomplete && 'A later cycle needs more calibration.'}
                  </p>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Cycle</th>
                          <th>Starting trees</th>
                          <th>Replanted</th>
                          <th>Loose seed balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reinvested.steps.map((s) => (
                          <tr key={s.cycle}>
                            <td>{s.cycle}</td>
                            <td>{fmt(s.trees)}</td>
                            <td>{fmt(s.next)}</td>
                            <td>{fmt(s.seedsRemaining)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ) : (
                <p>Reinvestment needs calibrated harvest and break yields.</p>
              )}
            </>
          )}
        </section>
      </div>
      <section className="panel stack">
        <h2>Compare consumables and saved scenarios</h2>
        <label>
          <input
            type="checkbox"
            checked={compareConsumables}
            onChange={(e) => setCompareConsumables(e.target.checked)}
          />{' '}
          Calculate consumable comparisons
        </label>
        {compareConsumables && <p>Songpyeon and Lucky Clover use the same timed block return calibration.</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Net WL</th>
                <th>Retention %</th>
                <th>Active minutes</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {alternatives.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td>
                  <td>{fmt(s.result?.profit)}</td>
                  <td>{fmt(s.result?.retention === undefined ? undefined : s.result.retention * 100)}</td>
                  <td>{fmt(s.result?.activeTotal === undefined ? undefined : s.result.activeTotal / 60)}</td>
                  <td>{s.error || 'Current input estimates'}</td>
                </tr>
              ))}
              {[...state.scenarios].reverse().map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{fmt(s.profit)}</td>
                  <td>{fmt(s.retention === undefined ? undefined : s.retention * 100)}</td>
                  <td>{fmt(s.activeTotal === undefined ? undefined : s.activeTotal / 60)}</td>
                  <td>
                    <div className="actions">
                      <button
                        className="btn"
                        onClick={() => download('growtree-scenario-' + s.id + '.json', s.snapshot)}
                      >
                        Export snapshot
                      </button>
                      <button
                        className="btn danger"
                        onClick={() => {
                          if (confirm('Delete this saved scenario?'))
                            void save(
                              { ...state, scenarios: state.scenarios.filter((row) => row.id !== s.id) },
                              'Scenario deleted.',
                            );
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
