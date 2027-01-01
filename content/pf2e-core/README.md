# Pathfinder 2e — data of the system

Downloadable data for the Pathfinder 2e family (`shared/content.ts`), built by `scripts/import-pf2e.ts`
(`npm run import-pf2e`) from the data of the pf2e system for Foundry VTT (https://github.com/foundryvtt/pf2e; code
Apache 2.0). Only entries whose `publication.license` is ORC are taken. The Russian text is the translation of the Foundry VTT
module «Русский перевод Pathfinder 2e и Starfinder 2e» by **Доктор#0353** (https://gitlab.com/gnuraco/pf2r), used
with the author's permission (its files by compendium, cached in `node_modules/.cache/pf2r`). `npm run build-content` packs it; the official author publishes it.

- `bestiary/pf2e.json` contains 1,284 stat blocks per language from Pathfinder Monster Core, Monster Core 2,
  NPC Core and Howl of the Wild. Each Russian card points to its English original via `origin`.
- `compendium/pf2e.en.json` and `compendium/pf2e.ru.json` contain the open compendium entries of those books and
  Player Core, Player Core 2 and GM Core. They include class features and hazards. The hazard records include
  their Foundry source in the entry footer for the full action list. The imported hazard text uses ORC-marked records and actions.
  The Russian book uses the Foundry translation for names, text and structured terms such as traits and sizes. Entries without a translation use the English text.
- `system/pf2e.json` defines the sheet and tracker. Package release 9 added consumables. The app carries their remaining
  quantities forward into the shared inventory, where the GM and player can add, restock and spend items directly.
- Release 10 (system format 17) declares advancement, shared inventory, sheet links, complex hazards and the optional
  Pathbuilder importer. The application supplies the file converter. The package contains only data.
- `content.json` is the package manifest. Raise `release` when the files change. Use `npm run import-pf2e -- --cached`
  to regenerate from the checked-out Foundry revision and cached translations.

## License

This product is licensed under the ORC License held in the Library of Congress at TX 9-307-067 and available online at
various locations including paizo.com/orclicense, azoralaw.com/orclicense, and others. All warranties are disclaimed as
set forth therein. Attribution: This product is based on the following Licensed Material: Pathfinder Player Core © 2023
Paizo Inc.; Pathfinder Player Core 2 © 2024 Paizo Inc.; Pathfinder Monster Core © 2024 Paizo Inc.; Pathfinder GM Core © 2023 Paizo Inc.;
Pathfinder Monster Core 2 © 2025 Paizo Inc.; Pathfinder NPC Core © 2025 Paizo Inc.; Pathfinder Howl of the Wild © 2024 Paizo Inc.

Scrying Glass uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy
(paizo.com/licenses/communityuse). We are expressly prohibited from charging you to use or access this content.
Scrying Glass is not published, endorsed, or specifically approved by Paizo. For more information about Paizo Inc. and
Paizo products, visit paizo.com.

Russian translation: «Русский перевод Pathfinder 2e и Starfinder 2e» for Foundry VTT by Доктор#0353
(https://gitlab.com/gnuraco/pf2r), used with the author's permission; that module is distributed under the Open Game
License 1.0a and Paizo's Community Use Policy.
