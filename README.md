# GrowTree

[Open GrowTree](https://arkexe.github.io/GrowTree/)

GrowTree helps you track your Growtopia farms, plan splices, and see whether a farming cycle can replenish your seeds and turn a profit. It runs in your browser. No account or installation required.

## Get started

1. **Farms** · Add a world and a plot. Use the checkboxes in the **Item** column to assign equipment, set a shared planting time, or open a combined Simulator session for plots of the same item. Bulk scheduling calculates each planted plot’s ready time from its item’s growth duration.
2. **Simulator** · Choose an item and enter your tree count, or load a saved farm. Community estimates model supported equipment and timed buffs. The optional reference comparison uses rarity and harvest tier for supported catalog items. The projection lists any missing yield inputs. Breaking time starts with known block hardness and an editable planning rate of two punches per second. Enter WL prices in the projection or use saved Market quotes.
3. **Collection** · Track your Rare Seed Pack goals. The suggested target is two farming worlds per item, and you can adjust or skip each target. Set a tree target to see how many seeds you still need after applying loose stock. Choose **Plan shortfall** to open Massing with the remaining planted-tree quantity and set aside the seeds already counted toward the target. Sort by replant coverage to compare expected seed recovery against replant targets across your planted plots.
4. **Catalog and Massing** · Zoom the recipe tree with the mouse wheel and drag across its branches. Cited community buy shortcuts appear automatically where available. Choose **Start from basics** or edit the seed purchase list to plan a different route. With a saved calibration, the plan shows which batches to grow and harvest, estimated workload, and projected seed shortfalls. Compare the route’s seed purchases and expected consumable costs with buying the target seeds directly.
5. **Overview and History** · Rank planted plots by seed recovery, profit, or active time. Open **Log cycle** from the harvest schedule or farm registry to preview ending inventory and record purchases, sales, or transfers. Search recorded cycles and compare actual seed recovery and breaks with the saved projection. Record actual sales and expenses in WL to track realized net proceeds separately from projections.
6. **Market** · Enter buy and sell quotes for portfolio valuations and cycle estimates.

## Keep your progress

Your farms, quotes, and saved scenarios stay in the browser profile where you entered them. Before clearing browser data or switching devices, choose **Settings → Export full backup**. Use **Restore workspace backup** to bring your progress into another browser.

## About the estimates

Market quotes are entered manually and can go stale. Unknown prices and mechanics are shown as **Unknown**. Item coverage and equipment projections depend on the available sources and your measurements. See [data sources and catalog attribution](docs/DATA_SOURCES.md).

GrowTree is an independent Growtopia fan project for manual tracking and planning.

## Development

See [local setup and deployment](CONTRIBUTING.md) or use the [code map](docs/DEBUGGING.md) to find a screen, calculation, data source, or storage module.

Growtopia artwork © Ubisoft.
