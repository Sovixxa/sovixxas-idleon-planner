# Planner coverage against the installed v1.25 game

The reference is `distBuild/static/game/N.js` from the supplied Steam `resources/app.asar`. The local reference extract is `../audit/N-installed-nov15.js` with SHA-256 `0e47e87bbe36198cbecc41943ea3cd8949f51e9350a4c125d67e3b7de9771ba4`. The earlier catalog update and Cooking work are documented in [UPDATE-1.25.md](UPDATE-1.25.md) and [COOKING-AUDIT.md](COOKING-AUDIT.md).

## Added or corrected

| Planner page | Coverage added | Game data checked |
| --- | --- | --- |
| World 1 · Forge | Saved ore, barrel oil and bars by Forge slot, slot unlocks and the next upgrade prices. Forge Bonuses and Anvil Upgrades remain reachable from the same page. The old Smithing link opens Forge. | `ForgeItemOrder`, `ForgeItemQty`, `ForgeLV`, the Forge slot actor and 376 prices from `ForgeUpdateCosts`. |
| World 2 · Alchemy → Liquids | Balances, caps, hourly regeneration, fill time, cauldron upgrades and lock requirements. The model accounts for liquid-specific bonuses and the Toxic Hg gate. | `CauldronStats`, `CauldronLvsBrewREQ`, `cauldronp2wbonuses`, the saved upgrade levels and companion bonuses. Native calculations and upgrade requirements were compared in 200 scenarios. |
| World 2 · Weekly Bosses | Save-week, current and future rotations, 15 turns and their action choices, boss HP, saved attempt/progress, trophy balance, theme ownership and reward affordability. Action values are before battle effects. | `WeeklyBOSS`, `WeeklyTASK`, `WeeklyACTION`, `WeeklySHOP` and the saved Weekly Boss counters. Native RNG parity spans 500 weeks. |
| World 4 · Lab → Mainframe | Saved character positions, connection ranges, active nodes and jewels, and four Jade Emporium bonus nodes. The bonus decoder checks every candidate in range and respects unlocks. | `LabBonuses[0]`, `NinjaInfo[0]`, saved `Lab`/`Ninja` data and the native Mainframe activation loop. |
| World 5 · Gaming → Logbook | Saved plant discoveries and crowns, unlockable families and stages, and the Rat Crown bit multiplier. The Garden shows the Rat, and the Superbits page decodes all 72 entries. | `Gaming[11]`, `Research[11]`, the extended `Number2Letter` encoding, and cap checks from Superbits and the Jade Emporium. |
| World 5 · Divinity | Jade Rock at artifact tier 7 now contributes the full sevenfold bonus to Divinity points. | The installed artifact loop reads the tier-7 description in `ArtifactInfo[18][15]` and applies the multiplier before computing Divinity points. |
| World 7 · Minehead | Saved board stats and income, all 30 upgrades with current effects, next costs and requirements, and boss HP/depth-charge requirements. Includes the Spelunking effect on required charges. | Native Minehead upgrade/boss and board handlers, `Motherload`, `Spelunk` and Research unlocks. |
| World 7 · Glimbo | All 22 trades now show saved levels, adjusted costs, stored items and the Vault cap each trade raises. | Native Glimbo trade handler and catalog, saved Glimbo levels, storage and the Vault cap extension. |

## Cross-checks and remaining coverage

- Catalog parity covers 94 direct and transformed comparisons against the Steam extract. Separate formula checks exercised gathering and AFK EXP, the 3D Printer, Divinity, Farming Land Rank EXP, Royal Guardian Outposts, Sneaking gemstones and Summoning. The site already has dedicated Library, Trapping, Refinery, Research, Sailing, Farming and Sneaking planners or saved views.
- Forge and Anvil display saved production and timing. Cross-character material demand and crafting route plans remain open.
- The Lab view shows the arrangement from the exported save. Suggested character placements and swap comparisons remain open.
- Sailing shows effective speed, loot and remaining time. Captain reassignments and alternative island routes still need a comparison tool.
- Pet Raids and the Grand Tournament show the activity fields available in the export. Raid results, difficulty unlocks and current standings depend on the corresponding server snapshot. Minehead's in-run damage depends on board state and buffs while playing.

Imported values describe the save snapshot. Missing fields remain unknown when the game data alone cannot supply the saved value.

## Follow-up coverage

| Page | Changes |
| --- | --- |
| Pets | Fixed the numeric zero token sentinel. Added Grand Tournament match history and standings, both Pet Mart counters, crystal affordability, and saved raid registration and reward odds. |
| World Tasks | Restricts rotating tasks to Worlds 1–4. Added today's selected task, progress, claims, crafting unlocks, merit balances and upgrade costs. |
| Forge, Anvil and Worship | Forge refill and production timing, saved Anvil hammer assignments and output, and per-character Worship charge and soul yield where the save has the inputs. |
| Lab, Rift and Breeding | Chip Repository rotations and material requirements, all-skill Rift Mastery progress, and the Breeding egg rack and incubation timer. |
| Sailing, Farming and Sneaking | Effective voyage speed, loot and time remaining. Fixed Organic Exotic effects, Freexotic's cap and Day/Night prices. Added per-twin Sneaking stealth and detection. |
| Royal Armory and Zenith Market | Applied native discounts, finite discount uses, price curves and rounding. |
| Gallery, The Button and Dancing Coral | Effective Gallery bonuses, character-specific Button progress and skips, and discounted Dancing Coral prices with affordability. |

## Initial production verification

`npm test`, `npm run build`, and `npm run test:release` passed. The built site passed a 142-page navigation sweep with a full save at 1440 and 390 pixels, with zero uncaught page errors, missing local assets, or page-width overflows. Focused desktop and mobile tests covered Forge, Alchemy Liquids, Weekly Bosses, Lab, Gaming, Minehead, and Glimbo. The detail popovers passed viewport, dismissal, and unchanged-grid-height checks.

## Follow-up verification

The workspace export populated 11 tournament matches, 10 Pet Mart offers, three raid reward lists, 20 voyages, 11 Anvil characters, 11 Worship characters, 16 adjusted Farming prices, 15 unlocked Breeding egg slots, and all 20 Rift mastery totals. Focused tests also exercised partial imports and a seeded in-progress Forge queue. The final production release passed desktop and mobile checks for all follow-up pages.

`npm test`, `npm run build`, and `npm run test:release` passed. The final build's full-save navigation sweep covered 145 pages at 1440 and 390 pixels with no page errors, missing local assets, or page-width overflow.

Independent native comparisons covered 344 production and Worship cases, 216 Sailing cases, 440 Chip Repository cases, and the corrected market prices, bonuses, task requirements and unlocks. Sneaking estimates use the inferred active character from the export for shared effects. Button progress and production forecasts label estimates where the save provides inputs for a calculation.
