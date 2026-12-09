# Delivery plan

1. Build a local SQLite dashboard with farm CRUD, import/export, collection targets and valuations. Ship the pure calculator in the same slice.
2. Add source-gated equipment effects, calibrated break timing, timed consumables, saved scenarios and immutable actuals.
3. Expand sourced recipes and inventory-aware massing.
4. Keep manual market prices available while investigating authorized APIs and local sprite permissions.

Use Node 24's built-in SQLite adapter. The local service binds to loopback and stores data in .data by default.
