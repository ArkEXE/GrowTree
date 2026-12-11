import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import icons from '@/data/equipment-icons.json';
import { effects } from '@/domain/cycle';
import { profileInputs } from '@/domain/model';
import { initialState } from '@/data/catalog';
import { Simulator } from '@/features/simulator/simulator';
import { EquipmentIcon } from './equipment-icon';

it('has a bundled PNG and provenance for each simulator equipment and role icon', () => {
  const expected = [...effects.map((effect) => effect.id), 'fuel', 'fist', 'pickaxe', 'rayman'];
  expect(Object.keys(icons).sort()).toEqual(expected.sort());
  for (const { itemIcon, article } of Object.values(icons)) {
    expect(article.startsWith('https://growtopiawiki.com/w/')).toBe(true);
    expect(itemIcon.source).toMatch(/^https:\/\/cdn\.growtopiawiki\.com\/sprites\/\d+\.png/);
    const data = readFileSync('public' + itemIcon.path);
    expect(data.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  }
  expect(renderToStaticMarkup(createElement(EquipmentIcon, { id: 'ances' }))).toContain(
    '/equipment/ances.png',
  );
});

it('shows Blue Ancestral levels with actual equipment icons and omits the old toggle', () => {
  const markup = renderToStaticMarkup(
    createElement(Simulator, { state: initialState, save: async () => true }),
  );
  expect(markup).toContain('Blue Ancestral');
  expect(markup).toContain('<option value="6">Level 6');
  expect(markup).toContain('/equipment/ances.png');
  expect(markup).toContain('/equipment/fuel.png');
  expect(markup).not.toContain('Rabbit’s Foot');
});

it('ignores removed Rabbit’s Foot in active presets without editing historical inputs', () => {
  const inputs = { rabbit: true, ances: 6, breakOverride: 0.15 };
  expect(profileInputs({ id: 'test', name: 'Old preset', inputs }, 'item')).toEqual({ ances: 6 });
  expect(inputs).toEqual({ rabbit: true, ances: 6, breakOverride: 0.15 });
});
