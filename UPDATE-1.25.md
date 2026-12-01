# IdleOn v1.25 Cape Vine update

The supplied Steam archive contains **The Cape Vine v1.25**. Its packed game source, `distBuild/static/game/N.js`, matches the local `audit/N-installed-nov15.js` snapshot (SHA-256 `0e47e87bbe36198cbecc41943ea3cd8949f51e9350a4c125d67e3b7de9771ba4`). The locally saved November 22 web client was used as a secondary check. Its extracted static tables agree with the Steam archive.

## Coverage

- **Cape Vine** shows saved deposits in slot order, regular and Golden Vine effects, their shared multiplier, and the next class-level requirement. The game handler applies 25% in regular slots. The game's help text says 20%. The page follows the handler. The native base-stat loop uses Hat Rack totals and the final deposited cape. The character stat engine preserves that behavior and uses the character's World 4 gate to switch from equipped-cape stats to Vine stats.
- **Rift** shows seven Research Skill Mastery milestones that use the sum of the roster's saved Research levels at Rift raw index 15 or higher. Research calculators include the unlocked point and EXP bonuses. The Rift page also shows the minimum and maximum Observation roll rewards.
- **The Slab** uses all 1,938 native entries in game order. The restored entries include Funny 2hr Feather, Funny 2hr Slice, and Lovely Balloon. The equipment and companion catalogs include Lovely Balloon and Cathie, with their artwork. Cape results in the stat item catalog link to Cape Vine.
- **The shared calculators** include the updated Expanded Barracks, Pit O’ Pages, Killroy masterclass drops, and Farming Land Rank EXP rules. The 3D Printer page now displays saved-setup estimates, including the Legend Talent contribution. Eclectic Sigil damage and Clamworks Worker's Comp already use the current behavior. The Temple reads the stored torch balance directly.

## Verification

- Catalog audit checks 93 direct and transformed tables. Slab tests compare every item ID and ordering, including saved discovery and the three new sprites.
- Research mastery tests compare 495 cases against each of the two local clients. Cape Vine math is checked against the native bonus handler and gear gate.
- Playwright checks open the Cape Vine and Rift popovers on desktop and mobile. Cape Vine tests include empty and replaced saves, native dismissal, and layout stability.
- The full regression run exposed a missing Arcade dependency in two Account Review workers. Both workers now load the shared Arcade model before initializing Fountain calculations.

The general account import comparison still expects a full export. Cape Vine can display deposits from a partial save that includes them.
