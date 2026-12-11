import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { initialState } from '@/data/catalog';
import { Simulator } from './simulator';

it('opens a farm selection with combined trees, loose blocks, and available capacity', () => {
  const itemId = initialState.items[0].id;
  const plot = { worldId: 'world', itemId, seeds: 0, blocks: 2, notes: '' };
  const state = {
    ...initialState,
    worlds: [{ id: 'world', name: 'EXAMPLE', capacity: 100, tags: '', notes: '' }],
    plots: [
      { ...plot, id: 'first', trees: 20 },
      { ...plot, id: 'second', trees: 30 },
      { ...plot, id: 'untouched', trees: 10 },
    ],
  };
  const markup = renderToStaticMarkup(
    createElement(Simulator, {
      state,
      save: async () => true,
      initialPlotIds: ['first', 'second'],
    }),
  );
  expect(markup).toMatch(/Replant 50 trees.*Capacity 90.*4 loose/);
  expect(markup).toContain('<option value="first" selected=""');
  expect(markup).toContain('<option value="second" selected=""');
  expect(markup).not.toContain('<option value="untouched" selected=""');
});
