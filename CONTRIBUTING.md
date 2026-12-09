# Contributing to GrowTree

## Local development

Install Node.js 24 LTS and run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Run `npm run verify` for tests, type checking, lint, the production build, and the static export check. The build writes `out/`. See [Debugging GrowTree](docs/DEBUGGING.md) for the code map and troubleshooting.

## Working on a change

1. Create a branch from `main` for a focused change.
2. Keep calculations independent of React and browser storage. Use synthetic fixtures or sanitized examples for tests.
3. Run `npm run verify` and review `git diff --staged` before committing.
4. In a pull request, describe the behavior change, checks run, and any data assumptions.

For item and mechanics changes, preserve catalog IDs, cite the source and revision or retrieval date, and keep measured inputs separate from catalog data. See [data sources](docs/DATA_SOURCES.md) and [project instructions](AGENTS.md).

Use synthetic data in bug reports. Keep world names, personal exports, databases, local settings, and credentials out of public issues and commits.

## Deployment

The [Pages workflow](.github/workflows/pages.yml) builds and deploys `out/` after pushes to `main`. For initial setup in a new repository, select **GitHub Actions** under **Settings → Pages**, then run **Deploy GrowTree to GitHub Pages** from **Actions**. The workflow reads the project site’s base path from Pages metadata.

## Legacy SQLite workspaces

If you have an old SQLite database, run `npm run backup:legacy` to export `.data/growtree.sqlite` to `.data/growtree-backup-legacy.json`. Import the JSON through **Data management → Restore workspace backup** on the site. The exporter reads the database without modifying it and refuses to overwrite an existing backup. For other paths, run `npm run backup:legacy -- path/to/database.sqlite path/to/backup.json`.
