# Debugging GrowTree

## Where to look

| When you want to change | Start here |
| --- | --- |
| Page entry, layout, styles | [Next.js app](../src/app/) |
| Tabs, navigation, notifications | [Dashboard](../src/features/workspace/dashboard.tsx) |
| Farm, collection, market, and history screens | [Feature screens](../src/features/screens/) |
| Calculator controls, field labels, and result display | [Simulator](../src/features/simulator/) |
| How item stats, farm capacity, and saved prices fill calculator fields | [Cycle defaults](../src/domain/cycle/defaults.ts) |
| Yield, seed recovery, and profit | [Cycle engine](../src/domain/cycle/engine.ts) |
| Equipment rules, accepted inputs, and buff timing | [Equipment](../src/domain/cycle/equipment.ts), [input validation](../src/domain/cycle/schema.ts), and [workload](../src/domain/cycle/workload.ts) |
| Item picker, icons, and display helpers | [Shared UI](../src/shared/) |
| Recipes or grow-time dependencies | [Massing planner](../src/domain/massing.ts) |
| Valuation and farm projections | [Prices](../src/domain/prices.ts) and [portfolio](../src/domain/portfolio.ts) |
| Bundled items, source mapping, or catalog updates | [Catalog loader and snapshots](../src/data/) |
| Valid record shapes and consistency checks | [Workspace model](../src/domain/model.ts) |
| Save, restore, revision conflicts, or CSV | [Storage and transfer code](../src/storage/) |

The route renders the dashboard. Each tab owns its controls and calls pure domain functions. The dashboard’s [workspace hook](../src/features/workspace/use-workspace.ts) coordinates UI state and save messages. IndexedDB validates and commits a workspace revision in one transaction. The `@/` import prefix points to `src/` in both TypeScript and Vitest.

## Local files

- `node_modules/` contains installed dependencies. `.next/` contains Next.js output and the TypeScript cache. `out/` contains the static site for Pages.
- `.data/` can contain the legacy database and private backups. `.runtime/` can contain a local Node.js installation and maintenance files. Both directories are ignored by Git.
- `public/` contains the sprites served by the static site. `src/data/` contains the catalog snapshots and sprite manifests described in [Data sources](DATA_SOURCES.md).

## Reproduce and verify

- Run `npm run dev` and inspect the Console tab of the browser developer tools for UI errors. Start with **Simulator → Load synthetic fixture** to reproduce the documented 2,450-tree projection.
- Run `npm test -- src/domain/cycle` for cycle calculations or `npm test -- src/storage/browser-store.test.ts` for save and restore.
- Run `npm run format` to format app and TypeScript source. Run `npm run verify` for tests, types, lint, build, and static output.
- In browser developer tools, open **Application → IndexedDB**. Look for `growtree:/` for a root preview or `growtree:/REPOSITORY` on a Pages project site. The `workspace` store holds the `current` record. Check its revision when debugging conflicting saves. Export a backup before clearing or changing any site data.
- For a blank Pages site, check the Network tab for missing `_next` JavaScript or CSS files. Compare the URL prefix with the Pages workflow’s base path. Re-run the production build before trusting an existing `out/` folder.
- If `next build` reports a dynamic `/api/workspace` route, run `git status --short`. The browser app uses IndexedDB and the old SQLite API must stay outside the Next.js routes in `src/app/`. The standalone `npm run backup:legacy` command can still export an old SQLite file.
