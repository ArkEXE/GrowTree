# Contributing to GrowTree

Use Node.js 24 and the package-lock file. Setup commands are in the [README](README.md).

1. Create a branch from `main` for a focused change.
2. Keep calculation code independent of React and the database. Use synthetic fixtures or sanitized examples for tests.
3. Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`.
4. Review `git diff --staged` before committing. Stage only files related to the change.
5. In a pull request, describe the behavior change, checks run and any data assumptions.

For item and mechanics changes, preserve catalog IDs and include a source link, version or retrieval date. Document unknowns and separate verified values from manual calibration. See [data sources](docs/DATA_SOURCES.md) and [project instructions](AGENTS.md).

Use synthetic data to report bugs. Keep world names, real portfolio exports, databases, local configuration and credentials out of issues, pull requests and commits.
