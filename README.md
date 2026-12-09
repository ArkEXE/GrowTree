# GrowTree

GrowTree is a browser-based farming portfolio and production planner for Growtopia. Track worlds and inventory, compare equipment-aware farming cycles, and plan seed purchases and splicing. Open the deployed site to use it. Visitors need only a modern browser.

| Workspace | What it does |
| --- | --- |
| Farms and portfolio | Manage multiple plots per world, track readiness and inventory, and estimate bid and replacement values. |
| Catalog and RSP collection | Search the cross-game catalog, browse sourced recipes and seed evidence, and set collection targets. |
| Cycle simulator | Compare seed retention, break workload, consumable costs and projected WL profit. |
| Massing | Expand a recipe tree, allocate owned seeds and estimate purchases and growth time. |
| Market and history | Record bids and asks, import CSV, and compare logged cycle actuals with saved projections. |

## Use GrowTree

Open the website URL shown in your repository’s **Settings → Pages** or on its `github-pages` deployment. The first visit starts with the bundled catalog and an empty portfolio. GrowTree saves your worlds, inventory, scenarios and history in IndexedDB in the current browser profile for that site. Personal workspace data stays in the browser.

Use **Data management → Export full backup** before clearing site data or switching browsers, devices, or site addresses. **Restore workspace backup** loads that JSON in the destination browser. Private browsing can discard site data when the session ends.

## Develop locally

Install Node.js 24 LTS, which includes npm. From the project root, run:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). `npm run build` exports the production website to `out/`. Serve that directory through a static web host to preview the production build.

### Bring an old workspace to the website

Import an existing JSON backup through **Data management**. If you have the old SQLite file but lack a JSON backup, run `npm run backup:legacy` from the development checkout. The command reads `.data/growtree.sqlite` and creates `.data/growtree-backup-legacy.json`. It leaves the database untouched and refuses to replace a backup file. You can pass an alternate database file and output file with `npm run backup:legacy -- path/to/database.sqlite path/to/backup.json`.

## Workflow

1. Add a world and an item plot in **Farms**. The initial world capacity suggestion is 2,450 and can be changed. The collection suggests two worlds per item and allows custom targets.
2. Enter bids and asks in **Market** or import CSV. Bids value seed-equivalent holdings and sale proceeds. Asks value replacement inventory and consumable expenses.
3. Open **Simulator** with a plot or use a standalone tree count. Enter measured yields and throughput. A synthetic fixture demonstrates the outputs. Save a calibrated loadout and assign it to a plot for portfolio projections.
4. Record completed harvest, break and replant inputs in **History**. Logging a cycle adjusts the plot inventory transactionally.
5. Open **Catalog** to find and plan items across the game. It includes the wiki’s full Splicable category, hundreds of tier guide recipes, and seed evidence from the farming guides. Use **Plan splice** on a catalog row, then choose whether **Massing** should produce trees or loose seeds. The planner allocates owned seeds in memory within each plan.

## Imports

Export the farm CSV and catalog JSON for their field structures. Catalog enrichment merges by `id`. Preserve existing IDs on updates. Supported optional catalog fields include `parentId`, `seedId`, `growSeconds`, `hits`, `maxFruit`, `recipe` (two catalog IDs), and separate `itemIcon` and `seedIcon` objects with a local `path` and provenance `source`. Put licensed image files in `public/sprites`. Market exports offer the corresponding CSV template. Price syntax includes `200/WL`, `3/2 WL`, and `5 WL each`.

## Calculation assumptions and coverage

- The bundled catalog retains versioned RSP membership and enriches older workspaces by preserving existing item IDs and user fields. Guide evidence means the item is cited in a sustained farming cycle or as a basic seed. Exact seed drop channels and rates, remaining recipes, game IDs, and sprites still require enrichment. See [data sources](docs/DATA_SOURCES.md).
- Most equipment projections use conditional combined manual overrides because precise stacking and item eligibility remain unresolved. The timed model treats break workload continuously, accounts for a scheduled pause, and uses independently calibrated return rates inside and outside the buff window. It assumes recoverable blocks are broken until exhausted.
- Missing rates or prices show as unknown. Explicit zero prices are supported. The seed replacement expense is an expected value and shopping quantities round up. Stale quotes remain visible after seven days.
- Massing uses expected yield and parallel growth for its schedule. Ingredient allocations are planning-only. It does not establish reservations in inventory or guarantee loose-seed output.
- Saved scenario snapshots, loadouts, inventory, quote history and cycle records persist. Live market access, automatic icon lookup, advanced buff interactions, and uncertainty simulation are pending.

## Checks

For the code map and troubleshooting steps, see [Debugging GrowTree](docs/DEBUGGING.md).

Run the full verification suite with `npm run verify`, or use the individual commands below.

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm run check:static
```

GitHub Actions runs these checks on Windows and Linux for pushes to `main` and pull requests. See the [contribution guide](CONTRIBUTING.md) for how to submit changes.

## Deploy on GitHub Pages

Create an empty repository on GitHub. From your local GrowTree checkout, substitute your actual repository URL in these commands:

```sh
git remote add origin https://github.com/YOUR-USERNAME/GrowTree.git
git push -u origin main
```

In **Settings → Pages**, set the source to **GitHub Actions**. In **Actions**, run **Deploy GrowTree to GitHub Pages** from `main` for the first deployment. Later pushes to `main` trigger it automatically. The workflow builds and publishes `out/`, with the repository path configured from GitHub Pages metadata. The deployment publishes app files and the bundled catalog. Each visitor gets a separate workspace in their browser. [GitHub Pages setup guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Data attribution

The bundled Wiki-derived catalog snapshots are attributed to Growtopia Wiki contributors and distributed under CC BY-NC-SA 4.0. See [data sources](docs/DATA_SOURCES.md) for snapshot provenance and scope. The catalog data license applies to those snapshots. This repository does not declare a license for the application code.
