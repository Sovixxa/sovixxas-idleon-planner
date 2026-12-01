# Breeding EXP optimizer evidence

Formula source: local game client `../audit/N.js`, rechecked 2026-10-11.

- ActionBlock GiveBreedEXP: repeat hatch EXP = (2 + TotPetsFound^1.5 * 1.85^eggTier) * BreedingEXPmulti. Discovery/shiny offsets are 10/50, excluded from this repeat-hatch model.
- TotPetsFound sums only the available worlds of Breeding[1], using max(3, OptionsListAccount[117]). The W5 placeholder does not count toward EXP; the example save has 68 species, not 69.
- TotalEggCapacity = round(3 + Breeding[2][2] + GemItemsPurchased[119] + Tasks[2][3][2]).
- Rarity upgrade chance scans occupied slots in order, stopping at first success. Egg tiers cap at 11. Live processing uses (.29+.005*level)^(1+tier); catch-up when opening Breeding uses (.30+.005*level)^(1+tier). Both multiply by (1+.25*level) and achievement 221's 1.1 multiplier. Live processing additionally applies LegendPTS_bonus 32. Each consumed egg item adds one incubation interval; items can enter either processing path. Incubation interval does not depend on tray occupancy.
- Shattershell Iteration: empty tray after hatch has ceil(12*level^.698)% chance of receiving two normal eggs.

Simulation compares eleven policies: hatch the front egg immediately whenever it meets the target, including bonus eggs; otherwise generate one egg or make one upgrade pass on a full tray. 150,000 opportunities per policy, deterministic seeded randomness. Initial tray is empty. This is a finite sample estimate, not an exhaustive optimal-control result. It does not estimate wall-clock time or current saved-tray liquidation. Bulk use and offline catch-up do not allow the per-opportunity hatching assumed by the simulation. Very rare tiers report small/zero samples explicitly.

EXP multiplier and Purebred Eggs load from the save in a worker. Users can override them; a pending response does not overwrite edits. Failed loads retain manual controls. Save records are never mutated. The optimizer defaults to live processing and labels the separate catch-up path explicitly.

Validation: test-breeding-exp.js checks raw/string save shapes, EXP formula, locked tiers, multiplier invariance, and Shattershell yield against its analytic expectation (1+p)/(1-p). Browser test imports a real save, navigates via the Breeding tab, changes rarity, checks mobile overflow and console errors.

## EXP Bonuses subtab (2026-10-03)

The nested Optimizer / EXP Bonuses navigation preserves optimizer form values. The bonus panel reuses Artifact Find Chance’s expandable table, search, categories and hide-maxed behavior. Its worker reads the same bundled account parser as Sailing, with cleanup on tab/page changes and a retryable reference-only error state.

Client BreedingEXPmulti has 11 additive terms: highest talent 372, MainframeBonus 105, meal BrExp, 2 × Breeding[2][0], min(5 × CardLv(w4a2), 50), stamp BreedExp, vial BreedXP, statue 21, 25 × breeding mastery, vote 16 and Vault 59. AllSkillxpMULTI has precisely three factors: Meritocracy 10, Legend talent 20 and companion 32. Ordinary All Skill EXP gear/cards/Bloque are not additional terms here.

Reference levels and names verified against bundled website-data and parsers. TV currently reaches card Lv 7 / six stars (+35%), despite the formula's +50% safety ceiling. Nothing caps at level 100 (+200%). Capachino caps at 13 before vial effects. Breeding Knowledge base cap is 100, with account cap/effect extensions. Skillium starts with a four-level cap and Brown Fever adds up to three. Stamp material caps and statue levels are not permanent limits. Meal caps use the account's current cooking maximum. Jewel, meal, vial and Vault bonus caps retain current account boosters; weekly ballots are conditional, not permanent unlocks.

Acquisition reference for Nest Eggs Stamp: Oinkin’s Diner Deliverer, also verified at https://www.digitaltq.com/wiki/idleon/quests/oinkin-69 . Formula/catalog authority remains the local game client and bundled data. Bonus model tests verify all 14 terms, reconstructed total, boosted maxima, uncapped rows and input preservation. Browser coverage checks nested navigation, worker values, search, filters, hidden maxima, returning to optimizer without resetting inputs and mobile width.

## Full breeding audit follow-up (2026-10-11)

`test-breeding-exp-client.js` executes the installed client handlers for the EXP pool,
all eleven egg tiers, capacity, rarity and Shattershell. TV contribution uses raw
CardLv, and stamp lookup uses the exact BreedExp stat rather than display text.
`test-breeding-audit.js` additionally checks all upgrade effects and gates, pet
power without a Hunter-family character, arena thresholds, shiny boundaries,
68 species mappings, and foraging math for all 26 territories.

Egg capacity export correction: read World 3 merit purchases from `TaskZZ2[3][2]` when canonical `Tasks[2]` is absent. The example export has 3 base + 5 Incubator + 5 gem-shop + 2 merit slots = 15, previously reported as 13. Regression checks now use the real exported save against the native handler and assert 15 in the browser.

Egg-use estimate audit: estimates are opportunities divided by hatches, conditional on supplying each opportunity with one consumed egg item and hatching between opportunities. They are not stack-use predictions or time-to-next-hatch estimates from the saved tray. The UI now states these assumptions beside the number and suppresses estimates below 100 hatches. Independent checks cover the no-refund Normal case, the geometric Shattershell refund expectation, guaranteed Copper upgrades, and EXP-multiplier independence.

Additional probability audit: 352 comparisons execute the live and catch-up chance expressions extracted directly from the installed client, covering all 11 egg tiers, four Rarity of the Egg levels, achievement on/off, and Purebred Eggs on/off. Both processing paths match.

## Pet power by egg tier

The optimizer uses the account parser's `eggsPowerRange` from the existing Breeding worker. The highest saved Breeding level and the account-wide Curviture of the Paw bonus feed the native `PetQTYonBreed` expression. The game clamps that talent multiplier to 1–2.1 and uses each egg tier both in the base multiplier and in the random roll bound. The table rounds both endpoints to whole numbers and reports potential power even when an EXP policy is locked or undersampled. The shiny hatch branch assigns 1 power separately.

`test-breeding-audit.js` checks both endpoints for all eleven tiers against the native handler across different Breeding levels, talent owners, active-character talent levels and the talent cap. `test-breeding-exp-browser.js` checks real-save range import, missing-save behavior, range persistence after optimizing and visibility on mobile.
