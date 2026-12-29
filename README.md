# Scrying Glass

**English** · [Русский](README.ru.md)

A game master's screen for tabletop sessions (D&D 5e, Fate Core, Mausritter and Forged in the Dark). The GM has a control window; the players see a
second display with portraits, backgrounds, maps with fog of war, handouts and the initiative tracker. On top of
that: music and ambience, scenes, a compendium, a GM journal and a bestiary with character sheets.

With three connected displays, the **Player display** panel offers an **Additional display**. Choose a display and what to show on it: **Maps** (including fog of war and tokens) or **Handouts** (such as images, notes and character sheets). Other content stays on the main player display. The panel previews both outputs, and you can change the assignment and content during play. Blackout covers both displays. When the additional display disconnects, the main display keeps showing its content. Use **Show on main display** to bring the paused content back.

On launch the app checks whether a new version is out (it asks GitHub and sends nothing else): if so, a banner at the
top of the window offers "Download" / "Skip this version". Turn it off in ⌘, → General → Updates, where "Check now" is too.

The interface is in English and Russian (⌘, → General → Language; by default — the system language if there is a
translation for it, otherwise English). The language switches at once, without a restart. The theme of the GM window — automatic
(as the system), dark, light, parchment (fantasy), space or neon (science fiction, cyberpunk), gothic (vampires, horror), western, wasteland (post-apocalypse) — is in the same place (⌘, → General → Theme). An adventure can have a theme of its own (the adventure menu → Theme): it is on while the adventure is open and travels with it in a file; the player screen keeps its
own look. The tab bar is the window's title bar, as in Obsidian (drag the window by its empty space): on in macOS,
a beta in Windows and Linux, where the system buttons go to the top right corner — ⌘, → General → Tabs in the title
bar (works at once). Over the side panel — search (⌘K), the roll log, the trash (with the number of items) and "Hide"; with the panel hidden, "Show" stands at the start of the tab
bar. At its right end — the list of all tabs with whole titles. The Player display title shows its status (a dot: closed,
open, blacked out) with quick "Open / Close" and "Black out", and "Hide": the hidden panel leaves its dot and
"Show" at the end of the tab bar. The built-in compendium
and the Fate compendium exist in both languages and follow the interface language.

## Installation

Ready builds are on the repository's Releases page (64-bit systems only):

- macOS (Apple Silicon): `scrying-glass-<version>-mac-arm64.dmg`, macOS (Intel): `…-mac-x64.dmg`
- Windows: `scrying-glass-<version>-windows-setup.exe`
- Linux: `.deb` (Debian, Ubuntu), `.rpm` (Fedora, openSUSE) or `.AppImage` (any distribution)

The app is not signed with Apple or Microsoft certificates, so the system warns on the first launch:

- **macOS**: "cannot verify the developer" or "the app is damaged". Drag the app to Applications and run
  `xattr -cr "/Applications/Scrying Glass.app"` in Terminal — or open System Settings → Privacy & Security and press
  "Open Anyway".
- **Windows**: SmartScreen — "More info" → "Run anyway".

## Development

    npm install
    npm ci --prefix server  # dependencies for the player relay and its tests
    npm run dev        # development: windows reload on save
    npm run build      # build into out/
    npm start          # run the built version
    npm test           # core tests
    npm run typecheck  # type check
    npm run import-srd # rebuild the D&D SRD bestiary in content/dnd5e-srd/ (needs the internet)
    npm run import-compendium # rebuild the D&D SRD compendium in content/dnd5e-srd/ (needs the internet)
    npm run build-content # pack content/<id>/ into dist/content/<id>.sgcontent (downloadable content of systems)
    npm run build-fate # build the built-in Fate compendium from scripts/fate-core.<lang>.md
    npm run build-fitd # build the built-in Forged in the Dark compendium from scripts/fitd.<lang>.md
    npm run import-pf2e # rebuild the Pathfinder 2e data in content/pf2e-core/ (needs git and the internet)
    npm run build-mausritter # built-in Mausritter creatures and compendium from scripts/mausritter-srd.<lang>.md
    npm run dist       # installer for your system in dist/ (electron-builder.yml)
    npm run icon       # build/icon.png from build/icon-dragon.png

Releasing a version: bump `version` in package.json, commit, `git tag v<version>` and `git push origin v<version>`.
GitHub Actions (`.github/workflows/release.yml`) builds macOS arm64 and x64, Windows x64, Linux x64 (deb, rpm,
AppImage) and creates a draft release — it only needs checking and publishing.

Interface text lives in dictionaries (`src/shared/i18n/`, `src/modules/<module>/i18n.ts`, `src/systems/i18n.ts`,
`src/main/i18n.ts`); English is the source, a missing translation fails the type check. A new language is a new set
of dictionaries plus its code in `LANGS` (`src/shared/i18n/core.ts`).

## The vault

On the first launch the app asks you to pick a vault folder, like Obsidian. Any tree can live inside:

    D&D/
    ├── Pumpkin Festival/
    │   ├── characters/
    │   ├── monsters/                ← monster and NPC cards of this adventure
    │   └── backgrounds/
    └── Curse of Strahd/
        ├── characters/              ← characters shared by the whole campaign
        ├── Chapter 1. Village of Barovia/
        │   ├── characters/
        │   ├── maps/
        │   └── music/
        └── Chapter 2. Vallaki/

The **Adventures** tab is the first in the strip: every adventure as a tile with its cover, system, what is in it
(scenes, encounters, cards, notes) and its place in the Community. "Open" makes it the current one; "⋯" — name and
system, cover, export, publish, delete. A picture dropped on a tile becomes its cover (`cover.jpg` in the adventure's
folder: it travels with the adventure and is the cover in the Community). Renaming moves everything the app knows of
the adventure; a published one stays the same entry in the Community — publishing again makes its new version.

**Supplements** live on the same tab: content to use in adventures — creatures and compendium entries (spells, items,
rules, your own entry types), any mix of them. "Create supplement…" asks its name, what it is (bestiary, spells, items,
rules, roll tables, collection) and its system. A click on a supplement opens its own page: creatures and entries on the left (with
"+" — a new one is made right in the supplement, nothing asks where to keep it), the one picked or its editor on the
right, and "Used in:" — ticks of the adventures that use it (also in an adventure's "Name and system…"). An adventure
sees the creatures and entries of the supplements it uses as its own. "Publish…" sends the supplement whole (creatures,
entries, pictures) to the Community, under "Supplements" with what it is about; a downloaded one comes into the vault as
a supplement, ready to be used in adventures, and gets new versions like an adventure. "Export…" saves it to a file
(it comes back as a supplement with "Import adventure…").

**Roll tables** are compendium entries of the type "Roll table", made without any markup: "+" next to "Roll tables"
on a supplement's page, "New table" in Tools → Roll tables, or "+" in the Compendium. The editor: the die by buttons
(d4…d100, 2d6 or any dice), rows as ranges and results (split, merge, add; a warning names the numbers no row covers),
"Grid" — a second die for the columns (the crit table: d10 rows × d6 columns). "Roll in the text" puts `{1d6}` into a
result (rolled with the table; a result may be several lines — Enter), "Link to a table" — a link to another table: it is rolled too, so tables chain (crit →
body part → effect). "Paste from text…" makes the table from numbered lines or a list copied from a PDF or a site.
"Roll" on the entry (or the dice button in Tools → Roll tables, where every table seen here is listed) puts the whole
chain into the roll log; there "Again", "Show to players" and "To Telegram". When the players roll their own dice,
type the number into "Rolled" next to "Roll" and press Enter, or just click the result in the table: it goes to the
log the same way (linked tables are still rolled by the app). Under "Offer in the roll log" a table is
marked for events: a natural 20 or 1, a fight begins, a new round, a participant goes down (no hit points; STR 0 in
Mausritter), a watch passes (Mausritter). When it happens, the log shows a line ("Goblin · is down") with a button
for each table marked so — the app doesn't roll by itself; with no such table nothing shows up. Inside, a table is a plain Markdown file (a table with
ranges in its first column and the `roll` field), so it travels with its supplement and can be edited by hand.

**Adventures** are top-level folders of the vault marked as adventures: "Create adventure…" in the switcher above
the side panel, or "Make an adventure" in the Files tab (on the first open, folders that already contain characters,
maps and so on become adventures). An adventure always has characters, monsters, backgrounds, maps and music folders —
missing ones are created on launch. Every tab except Files shows the current adventure and the "shared" part — what
lies outside adventures (for example, music in the vault root). Scenes belong to an adventure; scenes from older
versions are shared, and the scene editor can assign them an adventure. The switcher lists the five adventures
opened last (supplements are not there); the rest are under "All adventures…" — the Adventures tab.

**Files** shows the whole vault like a file manager: ↑ ↓ — the neighbouring folder, → — expand or enter,
← — collapse or go up (arrows work the same in every list on the left: journal, compendium, cards, tools, scenes,
maps, music). Selecting an adventure folder (or any folder inside it) opens that adventure at once; the root and
shared folders don't change the current adventure.

**Folder roles** are guessed by name: characters / npc — portraits, party / players — player characters,
backgrounds / locations — backgrounds, handouts / clues — handouts, maps — maps, music / audio — music,
monsters / bestiary / creatures — bestiary cards, compendium / reference — compendium entries,
journal / notes — the GM journal (Russian names are recognized too). Names can be changed or extended
in settings (⌘, → Files → Folder roles); the first name of a role is the one the app uses when it creates folders.
A picture from any folder can be shown to the players from Files.

**The caption under a portrait** on the player screen can be styled (⌘, → Characters): plain text with a shadow, a
ribbon, a scroll, a plaque, a stone slab, a cartouche, a brush stroke or a glow, your own color and any of the note fonts; a sample is shown right away. The caption is
the name of the card that uses the picture as its portrait, otherwise the file name (underscores become spaces). If the players don't know a character's name yet, the "?" button by
their row in the Characters block of the right panel shows them "???" instead. The
name under any tile (portrait, background, handout, creature, a file in Files) and in the map list (double-click) can
be edited in place: a portrait with a card and a creature rename the card, everything else renames the file itself.
Scenes, trays, map markup and card portraits survive the rename.

Clicking a tile shows nothing to the players — only its buttons do. Nothing hides until hovered: every tile always
shows the tab's main action (a portrait, a background, a handout, show) and «⋯» with all the rest (another way to show
it, combat, Telegram, draw over, a closer look, trash); a right click opens the same menu. Lists (maps, scenes, the
journal) work alike: the main button is always there, the rest — a right click or «⋯» on the selected row.
Double-clicking a picture opens it large: ← → — neighbours, Esc — close, the same buttons at the bottom.

## On the player screen

Any picture can be shown as a **portrait** (with a caption, several at once) or full screen as a **background**:
a location, a handout, an illustration. The background lies under the portraits and dims while they are on screen.
Both are on every picture tile: the tab's own as a button, the other in «⋯».

**Handouts**: notes, clues, letters, treasure maps — if you'd rather not print them. The Handouts tab shows pictures
from handouts / clues folders; the tile button shows the item to the players over the map and portraits (the scene
behind it darkens), pressing again removes it. Any picture can be shown as a handout from its «⋯» menu.

**Notes** — letters, orders, notices, diaries — are made right in the app: Tools → Notes, or "New note" in Handouts.
Text (headings, italic, bold, a "---" ornament) on parchment, old or light paper or dark leather; a straight, torn or
burnt edge; a sheet, a slip or a scroll; smooth, folded, crumpled or wadded paper; a signature. Marks are placed with
a click on the sheet and dragged around: splashes and drops of blood, smears, blots, fingerprints, a mug ring, stains,
wax drops, scorches, burnt holes, claw marks, wax seals (with an emblem or a letter, whole or broken) and ink stamps
with text around the edge. The pen draws right on the sheet — a map to a treasure, a sketch, arrows: inks of the note,
three widths, an eraser and undo (⌘Z); the players see the drawing with the text. The editor is in three parts: the
text and the sheet, the pen, the marks. Nineteen fonts with Cyrillic: handwriting, calligraphy, book faces, Old Russian, chronicle,
ancient manuscript, creepy ones (drips, distressed, beastly, a madman's hand, scratched over, charred); "shaky handwriting" makes the letters dance. A note is a
file "Title.note.json" in the adventure's handouts folder: it sits in Handouts and Files next to the pictures and is
shown to the players the same way. It saves itself; if the players see it, edits appear at once.

**Canvases** (Tools → Canvases, "New canvas" in Handouts, or "Draw over" on any picture) are handouts you draw: on a
sheet of the notes' paper, on a plain colour or over a picture of the vault (the picture itself does not change).
Pen, a see-through marker, line, arrow, rectangle and ellipse (outline, see-through or solid; Shift — square, circle,
15° steps), a bucket (a click fills a shape or a part closed by lines, under the drawing — rooms inside a filled
background stay as they are; a drag fills an area drawn by hand), text in the notes' fonts, an eraser and undo (⌘Z). A canvas is shown
like any handout — and while it is on the player screen, the players see every line as you draw it.

**Progress clocks** (as in Blades in the Dark) — a block in the right panel, in Forged in the Dark adventures: a circle of 4, 6, 8 or 12
segments for a danger drawing near ("The guards raise the alarm") or the party's work ("Picking the vault lock"). A
click ticks it forward, a right click — back; the eye shows it to the players, in the corner and size you pick; a full
clock glows. Each adventure has its own; they move with it in a .sgpack and go to the trash with it.

## Compendium

A section of its own in the left strip: spells, items, feats, conditions, rules and notes — what you look up during
the game. An entry is a Markdown file: in the adventure's compendium / reference folder, in the shared folder of the
vault or in the library (for all campaigns); it is easy to edit in Obsidian as well. Fields are the "properties" at
the top of the file:

    ---
    type: spell
    level: 3
    school: Evocation
    casting_time: Action
    tags: [fire, damage]
    ---
    A bright streak… [[Blinded]]

**Built in**: spells, magic items, feats, conditions and the rules glossary of SRD 5.1 and SRD 5.2.1 — in English
(the original) and in the Russian translation by OmnisGM, in the interface language (the edition — one, both or
none — is chosen above the list). They can be edited: the edit is saved to the library (for all campaigns) and
replaces the built-in entry everywhere — in the list, search, links; "Restore as in SRD" removes the edit.
"Copy to…" makes a separate entry. Search also works by the name in the other language (fireball — «Огненный шар»
and back); spell links from cards find the entry in any language. Spells can be filtered by level, class, school,
casting time, concentration and ritual (the filter appears when the Spells type is selected); the list is grouped by
level or alphabetical. Source: System Reference Document 5.1 and 5.2.1 © Wizards of the Coast, CC BY 4.0; Markdown of
both versions and the translation — OmnisGM (rules.omnisgm.com), CC BY 4.0. More in `content/dnd5e-srd/README.md`.

The D&D SRD (its creatures and compendium, about 1 MB) is not in the installer: it is the **data of the system**,
downloaded from the Community (in Systems, next to the systems themselves) — on the first launch with D&D ticked,
or by itself after an update from 0.65. Settings → Game systems shows what is installed (Remove) and what can be
downloaded; «System data from a file…» installs an `.sgcontent` file; without it Cards and the compendium of a D&D
adventure offer «Download».

In **Fate Core** adventures the Fate rules are built in instead of the D&D SRD (the ladder, dice, outcomes, the four
actions, aspects, invokes and compels, fate points, conflict, stress, consequences, contests, stunts, milestones, NPCs)
together with all 18 skills and sample stunts — a retelling of the Fate Core SRD in English and Russian written for
the app (Evil Hat Productions, CC BY 3.0). The texts are in `scripts/fate-core.<lang>.md`; `npm run build-fate`
builds `content/fate-core/compendium/fate-core.<lang>.json` from them.

In **Mausritter** adventures the Mausritter SRD 2.3.1 is built in, in English and Russian (the Russian text is a
translation made for the app): the rules by chapter (making
a mouse, inventory, saves, combat, magic, hirelings and warbands, gear and prices, running the game, hexcrawl and
adventure site toolboxes, useful tables), the 15 spells with their recharge, and the 11 creatures as cards (cat,
centipede, crow, faerie, frog, ghost, mouse, owl, rat, snake, spider — with their variant tables). The texts are in
`scripts/mausritter-srd.<lang>.md`; `npm run build-mausritter` builds `content/mausritter/bestiary/mausritter.json` and
`content/mausritter/compendium/mausritter.<lang>.json`. This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams, and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.

In **Forged in the Dark** adventures the FitD rules are built in (dice pools, the twelve actions and three attributes,
the action roll with position and effect, the Devil's bargain, consequences, harm, resistance and armor, stress,
trauma and vice, load, coin and stash, advancement, plans, the engagement roll, flashbacks, teamwork, downtime with
payoff, heat, wanted level, entanglements and its activities, rituals, crafting, the crew: tier, hold, rep and turf,
faction status, claims, upgrades, cohorts) together with 58 sample special abilities of scoundrels and crews — a
retelling of the Blades in the Dark SRD in English and Russian written for the app, without the original setting.
The texts are in `scripts/fitd.<lang>.md`; `npm run build-fitd` builds `content/fitd/compendium/fitd.<lang>.json` from
them. This work is based on Blades in the Dark (found at http://www.bladesinthedark.com/), product of One Seven Design, developed and authored by John Harper, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).

**Pathfinder 2e** (the remaster) is an official system package, available in Settings → Game systems. The bestiary
has 1,284 stat blocks from Monster Core, Monster Core 2, NPC Core and Howl of the Wild, in English and Russian.
The compendium includes spells, conditions, actions, equipment, feats, ancestries, heritages, backgrounds, classes,
class features and hazards. Hazard entries list their Stealth, defenses and ways to disable them, with a Foundry VTT
source for the full block, which opens in your browser from the entry footer.
Use **To combat** on a complex hazard to add it to initiative. Its row rolls initiative with Stealth, tracks HP and AC
when the hazard has them, and opens its compendium entry. The hazard counts toward the encounter budget and stays linked
when the fight is saved as a prepared encounter.

A stat block rolls Perception, skills and saves, each strike three times (with the multiple attack penalty, agile weapons
−4/−8), damage and ×2 for a critical hit; a link opens the rule on the side. The tracker takes initiative from
Perception, conditions with a value («Frightened 2») have − and +; above a fight — the threat by the XP budget of GM
Core for the party's size and level. The data comes from the pf2e system for Foundry VTT (ORC entries only;
`content/pf2e-core/README.md`). Creatures are edited in a form (lists by commas, dice in a damage roll by themselves). Player characters come from
**Pathbuilder 2e**: «Import from file…» takes its JSON export (a file, or the page pathbuilder2e.com/json.php?id=<code>
saved), and «Paste a character» takes the JSON copied in Pathbuilder (Export JSON → Copy) — a sheet with the totals counted by the rules (rolls of attributes, Perception, saves, skills with ranks,
strikes, spells), feats, gear and money; «Update from Pathbuilder…» reads a newer export (a file or the clipboard); the sheet is edited in a form too (skills recounted from their ranks). At the table the sheet marks hit points, Hero Points, Focus Points and spell slots by rank — here and on the player's phone — with «Daily preparations», «Refocus» and «New session» to return them; the import fills in the slots and Focus Points.

The **Consumables** section has the same quantities on the GM's sheet and the player's phone. Use − to spend one, +
to add one, and × to remove the item. **Add item** takes a name and quantity, with suggestions from the built-in compendium. Enter an existing name
to add several units at once. **Undo last spend** returns a unit. The list survives rests and Pathbuilder updates. D&D
has the same controls under **Equipment**, alongside the sheet's equipment text and coins, and keeps the list on updates
from Long Story Short. Other system packages can turn on **Consumables** in the builder's Features tab.

On the D&D and Pathfinder phone sheets, **Advance character** opens a draft for classes or level, skills, feats, spells and related stats.
Players on the same local network can save their draft in the browser or send it to the GM. In the GM's **Sheets on
phones** panel, open the request to compare the changes and apply them or return them with a comment. Submitted drafts
stay in the vault after restart. The approved sheet and consumable quantities are updated independently of the draft.

This product is licensed under the ORC License (paizo.com/orclicense); Scrying Glass uses
trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy
(paizo.com/licenses/communityuse); we are expressly prohibited from charging you to use or access this content; Scrying
Glass is not published, endorsed, or specifically approved by Paizo.

The compendium is at hand from any tab:
- spells in stat blocks (in italics, as in the SRD) and in a character sheet's spell lists are links: a click opens
  the entry in a side drawer, "back" in it returns to the card;
- conditions in the initiative tracker: a click on the name — the description, the cross — remove;
- ⌘K (Ctrl+K) — search across entries, cards and journal notes: Enter — open on the side, ⌘Enter — in a tab.

Translations call the same thing differently: the "Other names" field (`aliases`, as in Obsidian) lists your own —
the entry is found by them too, including from a character sheet.

**Custom entry types** — the shapes button next to "+" in the list: for example, "Deity" with the fields "Alignment"
(a choice from a list), "Domains" (a list), "Symbol". Each field has a label, a key in the file header, a kind (text,
number, yes/no, choice, list), a hint and whether it goes into the line under the title ("Deity, lawful good, War,
Knowledge"). Types are shared by all campaigns (they live in the library); entries of custom types are created with
"+", edited and shown to the players like the rest.

Types: spell (`spell`), item (`item`), feat (`feat`), condition (`condition`), rule (`rule`), note (`note`); an entry of
an unknown type is shown as "field — value". On the left — search (by title, tags and text) and types, "+" — a new
entry (type and place); in the text — headings, lists, tables and [[links]] to other entries or monster cards,
"Back" — to the previous entry. "Show to players" puts the entry on the player screen as a sheet of paper (a long one
shrinks to fit); an entry can have a picture (an item, a place) — the players see it with the text. There too: editing with a preview (Enter,
⌘B / ⌘I / ⌘⇧X and Tab work as in the journal), a copy to another place, opening the file in another app,
deleting to trash.

## Journal

A section of its own in the left strip: the GM's notes for an adventure — a session plan, read-aloud text, game
summaries, plot ideas. A note is a plain Markdown file in the adventure's journal / notes folder (or in the vault's
shared folder), easy to edit in Obsidian too. On the left — the tree of notes: folders ("Sessions", "Locations",
"Ideas"). "Note" and "Folder" above the tree create in the selected folder (a clicked folder or the folder of the open
note). A right click on a note, a PDF or a folder — or "⋯" on the selected one — opens its actions: a new note or
folder here, rename, move to…, pin, open in another app, trash. Order — by dragging; dragging onto a folder moves a
note, a PDF or a folder into it; a folder is also renamed with a double click.
A note opens formatted, "Edit" (⌘E) — the Markdown text, which saves itself. As in Obsidian, Enter carries a ">" quote,
a list, a task or a number on to the next line (Enter on an empty item ends the list), ⌘B / ⌘I / ⌘⇧X make the
selection bold, italic or ~~struck through~~ (again — removes it), ⌘⇧. makes the lines a quote, ⌘Z undoes; the
same and more — a heading, a list, a task, a [[link]], a {1d20} roll — are buttons above the text (they can be
turned off in Settings → Journal; the compendium editor has them too):

    ## Arrival in the village
    > The road brings you to a palisade. A faded
    > wreath of wheat hangs above the gate.

    The guard wakes up: Stealth {1d20+2} vs 12. The headman — [[Headman Gilbert]].
    - [x] Meeting at the gate
    - [ ] The tavern

A ">" quote is read-aloud text (a highlighted box), "- [ ]" — a task with a checkbox (a click checks it right in the
file), {1d20+2} — a roll into the roll log on click, [[Title]] — a card, another note or a compendium entry (in a side
drawer; a card wins over a note or an entry with the same name). Notes and PDFs can be pinned — any number of them: the right panel lists their names, at hand during the game; a click
opens one in the side drawer over any tab, a second click closes it, the pin button unpins it. The pins travel with the
adventure file (.sgpack) and comes back with the adventure from the trash. Notes are found by ⌘K.

**PDF books and adventures** live in the journal too: drop a PDF on the Journal tab or its icon, or right onto a folder
of the tree (or put it into the journal folder) and it shows in the tree next to the notes. It opens right in the app — pages one under another,
selectable text, search (⌘F; Enter — the next match), the page number, zoom and fit to width; each file opens where it
was left. To look something up during the game without leaving the fight or the map, pin it: from the right panel
it opens in the side drawer over any tab. [[Book#12]] in a note opens page 12 of the PDF "Book" in the drawer.
PDFs are renamed, moved between folders and deleted like notes and travel with the adventure in a .sgpack.

## Tools

The Tools sidebar has the notes and the common tools (schedule, message to players, timer), then a section of the
current adventure's system: in D&D — the generators (names, NPCs, taverns, settlements, shops, items, dungeons,
weather, events, treasure), encounter difficulty, point buy, reshaping a stat block and travel; in Mausritter — the mouse generator, the
Mausritter tables, factions and constructions; in Forged in the Dark — the crew; Fate has no tools of its own yet. Tools of other systems are hidden; Settings → Tools
turns one on for a system where it is needed too (it shows in "Other systems"), remembered by the window.

**Encounter difficulty**: the current combat and every prepared encounter show a badge like "Moderate · 1,100 /
1,500 XP"; a click shows the scale and details. It follows the 2024 rules (SRD 5.2): every hero has an XP budget by
level (low, moderate, high), the enemies' XP adds up. Heroes come from the combat, or else from the adventure's player
characters (level from the sheet; a hero without a card is looked up by name); if there are no heroes anywhere — the
party from the setting in the same badge. XP comes from the enemy cards; allies and neutrals don't count. Sketch an
encounter and pick enemies in Tools → Encounter difficulty, and from there — straight "To an encounter".

**Name generator** (Tools → Name generator): race (human, elf, dwarf, gnome, halfling, dragonborn, tiefling), for
humans — origin: common names or one of the peoples of the Forgotten Realms (Calishite, Chondathan, Damaran, Illuskan,
Mulan, Rashemi, Shou — family name first, Tethyrian, Turami), gender,
form — just a name or a name and surname, nickname — none, simple ("the Lame") or epic ("Bane of Giants"). Filters —
length, sound (melodic, soft, harsh) and first letters; 1, 5, 10 or 20 names at once, Space — more. Each name has
"Copy" and a "favorite" star; favorites (shared by all campaigns, in the library) and history export to TXT and CSV.
The built-in lists are written for the app, in English and Russian. Your own lists are text files, one entry per
line; the file name says what's inside: `race_gender_kind.txt` (`human_man_names.txt`, `elves_woman_nicknames.txt`,
`dwarf_surnames.txt`; kinds — names, surnames, nicknames, epithets; race `any` — for all, or your own: `orc_man_names.txt`).
"Load lists…" puts them into the library (`names/<lang>/`, the language by the letters), and they are added to the
built-in ones; built-in or own lists can be turned off.

**Treasure** (Tools → Treasure): where (pockets, a stash or a chest, a lair hoard) and the heroes' level (1–4, 5–10,
11–16, 17–20) → coins, gems and art, valuable things, pocket finds and trinkets; each part rerollable. In D&D
adventures — magic items of the right rarity from the compendium (of the shown edition, your own items included; a
click opens the entry, in the journal they are [[links]]) and prices with the total in gold; in other systems —
curiosities and no prices. Copy, to the journal or to Telegram.

**Random events** (Tools → Generators, D&D only, comes with the SRD package): terrain (as for the weather, the city and the underground included), day or
night, danger (calm, tense, dangerous) and 1, 3 or 6 events → encounters, discoveries, obstacles, travellers, omens and
rumors (from the tavern generator), each event rerollable. Creatures in the text are links: a click opens the SRD card
on the side (in the journal they stay [[links]]). In D&D adventures an obstacle shows its check (skill and DC); on a
dangerous road an event can come with a complication. "To an encounter" on an encounter makes an encounter preset
with its creatures (weaker ones come in groups) and opens it in Initiative. Copy or to the journal.

**Travel** (Tools → Generators, D&D only, comes with the SRD package): distance in miles, on foot / mounted / by cart or a ship (airship, galley,
sailing ship…), pace, terrain, road and hours a day → the time on the way and the speed by the SRD travel rules of
the adventure's edition. In the 2024 rules the terrain caps the pace (a good road raises the cap a step) and gives the
encounter distance and the foraging, navigation and search DCs; in 2014 — difficult terrain halves the distance.
Also: what the pace gives (Perception, Stealth), the mounted gallop, and a long day past 8 hours — the Constitution
save DC for each extra hour. Ships keep their speed and can sail up to 24 hours a day.

**Wild magic** (D&D): the tables “Wild Magic Surge” and “Wand of Wonder Effects” are in the compendium of each edition and roll in Tools → Roll tables; spells in them are links. Tables made in the old Wild magic tool move to the compendium's library by themselves.

**Dungeon generator** (Tools → Dungeon generator): kind (tomb, caves, mine, temple, fortress, wizard's tower, sewers,
ruins), the heroes' level and any number of rooms from 3 to 30 → a "five-room dungeon": a guarded entrance, a puzzle, a
trap, the final fight and the reward (more rooms add lairs, quiet rooms, puzzles and traps); who built it and what happened to it, the entrance, the
atmosphere and a hook. Creatures are SRD cards by the level (a click opens the card); traps come from the trap generator, with how to
notice, disarm and pass them (saves, DCs and damage by the SRD in D&D adventures, a button rolls the damage, a trap
can be rerolled on its own), and the hoard comes from the treasure generator with magic items from the compendium.
The Map part draws the plan: built places as rooms and corridors, caves, mines and sewers as caves. The preview marks creatures, traps
and the hoard. "To Maps" makes it a map: creatures stand as tokens of their size under the fog, traps have hidden pins where they are,
each room has a hidden pin with its text, its creature card and a "Lift the fog here" button for exactly that room. Each part can be
rerolled; copy or to the journal (creatures and items as [[links]]). "To an encounter" on a room
with creatures makes an encounter preset of the current adventure with them and opens it in Initiative.

**Maps** (Tools → Map editor, any system). «New map…» generates a building, a cave, a town quarter, a forest, an open
field, a shore or a swamp with 3–30 rooms or places, drawn by the app; «Another one» rolls it again until you like it. Outdoors the places are clearings joined by paths, with trees, boulders, rivers
with fords, the sea or ponds around them. "To Maps"
in the editor adds the picture to the current adventure with the fog of war, a grid that matches its cells and a hidden pin on every
room or place. Numbers are only in the preview and on your pins: the players see a clean map.

A town quarter has squares, crossroads, streets and rows of houses. Its tavern, temple, shop, town hall and smithy stand
out on the map, and each gets a hidden pin with who runs it. With "Town walls" the quarter stands inside a stone wall with
towers at the corners and along it; the roads leave through gates and go on to the edge of the map.

The maps are furnished, drawn in the same manner: each room of a building is for something — a storeroom of barrels and
crates, barracks with beds and chests, a hall with a long table, benches, a hearth and a rug, a library of shelves, a
shrine with an altar, candles and pews, a crypt of sarcophagi, an armoury of weapon racks, a treasury, a ruin of rubble
and bones. A cave has stalagmites, mushrooms, bones, puddles and a camp; a town's squares have market stalls, carts and
crates; outdoors there are logs, stumps, bushes and flowers or reeds. Nothing stands in a doorway or on a clearing. In
the dungeon generator a room is furnished by its part in the story and the kind of dungeon (a tomb's lair is a crypt, a
fortress's guards sleep in barracks).

**Map editor**: change a generated map or draw one yourself from an empty field (a building, a cave, a town or open
country of a size in cells), without other programs. Brushes (a list at the top of the palette, by ground and buildings) paint the cells: floor and wall, a room (a rectangle that gets a
number and a pin), doors and pillars indoors; grass, roads, squares, sand, water, fords, trees and boulders outdoors;
houses, wells, the town wall and its towers in a town (a house stands in a forest or a swamp too). Outdoors a building can
also be put up of its parts: «Building» drags a rectangle of walls round a plank floor (a room built onto another shares
its wall), «Wall» and «Floor» go cell by cell, «Door» cuts a door into a wall, and «Roof» puts a roof over the whole
building or takes it off (two houses that share a wall have a roof each; a door between them makes them one). A map can have storeys and levels underground: «Storey»
in the top bar, with buttons for a storey on top and a level under the lowest. A storey is painted like the map, the storeys under it
dimmed; a level underground is rock to cut rooms from (a cave under a cave). Stairs, trapdoors and hatches of the levels over and
under show as dashed ghosts with ↑ or ↓, to line them up. Roofs, storeys and levels underground go to the Maps as layers of their
own: in the map's «Levels» section a click lifts the top roof or storey for the players during the game, and when nothing is left
over a place, goes down a level; the right button goes back; lava, ice, mud and
pits on any map; outdoors also cobbles, a stone road, a ploughed field, the sea (with a sandy shore), mountains, firs,
palms and dead trees. The ground takes a colour: spring, autumn, snow (with snow on the trees, the stones and the roofs), dry
steppe or ash outdoors; the time of day — dawn, dusk or night, when fires, torches, braziers, lamps, crystals, lava and
lit windows keep their light (one place at different hours — one map exported several times); a wooden, marble, dark or sandstone floor indoors.

Things come from the palette: about a hundred of them in furniture, stores, workshop, shrine, dungeon, town, cave and
outdoors; the groups fold, and a search finds a thing by name. A thing goes on a cell, on top of other things too (a
chest on a rug), but not on solid rock, water or a doorway: there its frame turns red and the line under the map says
why (a blank «building» map is all rock until a floor is painted); R turns it, dragging moves it, Delete or the right button takes it away. Several are picked with a
rectangle or Shift+click and move, turn and go together. A rug, a table, a puddle and others stretch by any side or corner; things stand on trees and boulders too (a nest on a
fir); a
rug, a bed, a tent and others take the colour you choose. Thickness 1–3, Shift+click draws a straight line, ⌘+Z undoes.
Walls and fences can also go along the sides of cells — «Edge» next to the thickness (T): drag along the grid lines for a thin
wall between two cells, the right button takes it away, the Door brush puts a door or a gate into it.
The eraser (E) takes everything under it — things, doors, walls and the ground; the right button takes away the thing
under the cursor, and where there is none it erases too. Every key of the editor is in Settings → Hotkeys. The wheel or two fingers scroll the map, a pinch or ⌘+wheel zooms around the cursor, and the
map can go past its edges; 0 shows the whole map, 1 — 100 %, + and − zoom. «View» (H) drags the map about with the
mouse; while editing, Space or the middle button does it; V picks things, B goes back to the brushes. The draft is saved by itself as
«Name.map.json» in the adventure's maps folder; «To Maps» adds the picture with the fog, a grid and a pin on every
room.

Rooms are built of floors and walls of any material, on any map: planks, stone flags, tiles, a carpet floor with a
gold border, an earth floor, marble; wooden, stone and brick walls. A door goes into any wall (taken away, the wall
closes again), and windows, curtains, banners, paintings, hunting trophies and wall shelves hang on the walls — enough
for a large tavern with its hall, kitchen and rooms.

Fences and fortifications: a palisade of sharpened logs, a picket fence, wattle, a dry-stone wall, an iron railing,
barbed wire, chain-link, a castle wall with merlons, a barricade, a hedge and a dry ditch (a moat is water); fences turn
corners and meet at crossings. A castle wall three cells thick, or two walls with a gap of one, gets a walk on top by itself; a gate goes
into any of them with «Door». Round and square stone towers and a wooden watchtower stand right on the wall; a ballista,
a catapult and stakes against horses are for the siege (in fantasy, gothic horror and the wasteland), with an army's camp beside it (a commander's tent, a
supply wagon, an armour stand, a drawbridge over the moat, a portcullis in the gate). Fantasy and gothic horror also have
magic places (a stone circle, an observatory, a pentagram, a necromancer's altar, floating books) and a town square (a
clock tower, a notice board, a sentry box, a pillory); any world has a festival (a carousel, a maypole, bunting, a fair
tent, a food cart, a puppet show, balloons), a graveyard (a fresh grave, an angel statue, grave lanterns, a wreath, a
shovel) and sewers (a drain grate, an outflow pipe, sludge, rats, a manhole). Fantasy has a harbour (a galleon at the
quay, a harbour crane, baskets of fish), an eastern bazaar (a rug stall, sacks of spices, a hookah, brass lamps), a
dragon's lair (a dragon's skull, giant ribs, dragon's eggs, scorch marks), a dwarven mine (a mine cart, rails, ore, mine
props, a rune door) and an elven wood (a tree house, a moonwell, a living arch, glowing flowers), a witch's swamp (a hut on stilts, drying
herbs, will-o'-the-wisps, a skull on a pole, a fairy ring), a jungle temple (a stepped pyramid, a serpent statue, a sun
altar, pressure plates, vines on the wall), an ice castle (ice pillars, an ice throne, someone frozen in ice, icicles)
and a volcano's forge (a lava forge, a giant's anvil, a fire vent, obsidian). Science fiction has a space station (an
airlock, a window onto space, hydroponics, oxygen tanks, a spacesuit) and a Mars colony (a habitat dome, a landed rocket,
a water extractor, a colony flag); noir and modern share a detective agency and a casino (an evidence board, a coat rack,
a roulette table, a card table, a slot machine); modern has an office and the metro (cubicles, a water cooler, a copier,
a turnstile, a metro car, a ticket machine); the wasteland has a bomb shelter (a blast door, an armoured exoskeleton, a
water purifier, a radio set, tinned food, a diesel generator). More fantasy: a monastery (a great bell, a scriptorium
desk, an herb bed, a reliquary), an enchanted library (a spiral stair, an armchair, piles of books, a rune carpet), a
goblin camp (a ragged tent, a heap of junk, a war banner, a bonfire of bones), a troll's cave (a troll's bed, boulders, a
huge club, a cooking pit) and a pharaoh's tomb (a golden sarcophagus, canopic jars, a jackal statue, hieroglyphs); a
cyberpunk quarter (a noodle stand, a hover bike, an implant chair, cables, graffiti) and an alien hive (a brood sac, nest
pods, hive resin, spines) for science fiction; a mad scientist's lab (an operating table, a brain in a jar, a lever panel,
a shelf of specimens) for gothic and noir; a hospital (a bed, a drip stand, a wheelchair, a bed curtain, an X-ray light
box) and a police station (a police car, a height chart, a barrier) for modern. Then a travelling circus (a big top, a ring, a beast
cage wagon, a tightrope, a sweets cart), harpies' nests (a nest with eggs, feathers), a vampire's ballroom (a chequered
dance floor, a fountain of blood, a coffin, a crimson throne), an underwater temple (a shell throne, a clam with a pearl,
a trident statue, a conch); a starship's bridge (a command chair, a helm console, a star chart, a forward viewport); a
school (desks, a blackboard, lockers, a globe), a supermarket (shelves of goods, a checkout, a trolley, a freezer) and a
petrol station (fuel pumps, a forecourt roof, tyres, oil cans). Also a dwarven hall (a dwarf statue, a rune forge, ale
casks, a stone feast table), a kobold warren (a spiked board, a dragon idol, a burrow), a dragon's hoard (a heap of gold
as big as you stretch it, a crown, a legendary sword), a wizard's lair (a teleportation circle, a crystal ball, a rack of
staves, a familiar's perch), a plague quarter (a dead cart, a marked door, shrouded bodies, a smoking brazier); an
asteroid base (a mining laser, an ore crusher, a docking clamp, mag boots), a cyber clinic (a surgical rig, spare limbs,
an implant case); a night club (a DJ booth, a lit dance floor, a velvet rope, a neon bar), an airport (an airliner, a
baggage carousel, rows of seats, a departures board) and a cinema (a screen, seats, a popcorn stand, a projector). Further: a troll's bridge (a humped stone bridge, a toll
sign), a knights' tournament (a tilt barrier, pavilions, a rack of lances, pennons), a royal kitchen (a roasting spit, a
bread oven, a kitchen table, hanging pans), an alchemist's garden (mandrakes, a herb spiral, a rose arch, a sundial), an
abandoned asylum (an iron cot, a shock chair, a padded wall, a straitjacket); a mech hangar (a repair gantry, a wrecked
walker, a spare arm, ammo crates), a building site (a tower crane, scaffolding, a cement mixer, traffic cones, rebar), a
container port (shipping containers, a container crane, a mooring bollard) and an amusement park (a Ferris wheel, a
roller coaster, bumper cars, candy floss, a ticket booth). Steampunk is a world of its own, with sooty cobbles outside
and brass deck plates inside: an inventor's laboratory (a difference engine, a dynamo, a diving suit, pneumatic tubes,
cogs in the wall) and a steam city (gas lamps, a steam carriage, a steam tram, a penny-farthing, an ornithopter, a factory
chimney), an airship station (a mooring tower, a boarding deck, a luggage trolley, a ticket kiosk) and a steam factory (a
steam hammer, a conveyor belt, a furnace, pressure gauges, a coal heap), and the workshops, the port, the circus, the mad scientist's lab and others of the older sets are there too.
Also a gryphon's eyrie (a nest with eggs, feathers), a plague doctor (a beaked mask and coat, jars of leeches, a
bloodletting tray), a prison ship (cryo cells, bunks), an ice research station (an ice drill, a weather mast, ice cores),
a restaurant (dining tables, a wine rack, a chef's range), a morgue (cold drawers, an autopsy table), a military base
(sandbags, a battle tank, a radar dish, a concrete bunker) and a campsite (dome tents, sleeping bags, a camper van, a
barbecue). The Wild West is a world too, on prairie dust: a saloon (swinging doors, a bar, a spittoon, a faro table,
wanted posters), a frontier bank (a teller's counter, money bags, a vault door), a sheriff's office (a jail cell, a desk, a
rifle rack), a railway station (a steam locomotive, cars, a water tower, a platform) and the open range (a covered wagon,
a hitching post, tumbleweed, a cattle skull, a wind pump, cacti). And an elven palace (a moon throne, a silver tree, elven lamps,
a fountain), an orc fortress (a bone throne, piles of skulls, a warg pen, a spiked gate), a sunken ship (a hull on the sea
floor, barnacles, an anchor chain, a drowned chest), a yeti's cave (a yeti's bed, chunks of ice, a mammoth tusk, a frozen
carcass), a cultists' lair (a black altar, a circle in blood, a sacrificial slab, hooded cultists); a terraforming station
(a terraformer, an air plant, a seed vault, soil beds); a speakeasy (a copper still, a hidden bar, a door with a peephole,
a poker table), a gym (a treadmill, a weight bench, a punch bag, dumbbells, a boxing ring) and a library with a newspaper
office (reading tables, a card catalogue, a rotary press, newspapers, an editor's desk).

A map has its world: fantasy, science fiction, gothic horror, steampunk, the Wild West, noir, modern or the wasteland (chosen for a new map, changed above the map). The palette shows the
things and grounds of that world and those of any: a tavern's kitchen (a bread oven, a spit roast, kegs, flour, hams…),
the forest and the road (a lean-to, a footbridge, a milestone, a wayside shrine, a bear trap), a port (a pier, bollards,
nets, an anchor, a buoy, a lighthouse), a temple and magic (a lectern, a font, a mirror, a crystal ball, runes, a
portal), a prison (iron bars, a rack, an iron maiden, a coffin, a chained skeleton, slime) and a village and a farm (a
henhouse, a scarecrow, sheaves, pumpkins, hens) in fantasy; a footbridge, a pier and a buoy go on the water; a ship and a colony (consoles, lockers, cargo, a holo table, a reactor, pipes, a ray gun rack, a rover, an
escape pod…), a lab, a city of the future and aliens (a med pod, a specimen tank, a robot, a force field, a hover car,
a holo sign, a crashed saucer, eggs, a cocoon, xenocrystals) in science fiction, with red or grey dust outdoors, metal
plates or a grating indoors and bulkheads for walls; a manor and its crypt (a candelabra, an organ, a grand piano, a
gargoyle, a mausoleum, tombstones, an iron railing, black roses, bats, a pool of blood) on graveyard grass in gothic
horror; an office, a bar and a street (a filing cabinet, a typewriter, a jukebox, a pool table, a sedan, a phone booth,
a newsstand, a chalk outline) on asphalt or linoleum in noir. Gothic horror takes the fantasy kitchen, shrine, prison and
farm too; noir takes the port. Modern has a home of today (a sofa, a television, a computer desk, a fridge, a stove, a
washing machine, a bicycle, a traffic cone) with the noir street on asphalt; the wasteland has car wrecks, tin shacks,
scrap barricades, tyres, toxic and burning barrels and radiation signs on cracked earth. Fantasy also has jungle and
desert (giant leaves, vines, a stone head, quicksand, cacti, a yucca, a bull skull, jungle ground) and a sailing ship (a
mast, a ship's wheel, cannons, a capstan, hammocks), the East (a pagoda, a torii gate, paper lanterns, tatami, raked sand,
bamboo, a koi pond) and an alchemist and a tailor (an alembic, a shelf of potions, a mannequin, a loom, bolts of cloth);
science fiction has a starship and a hangar (a captain's chair, a viewscreen, cryopods, a restraint chair, a shuttle, a
cargo loader, a landing pad, drones). Fantasy and gothic horror also have a mill, a stable and a forge (a windmill, a water wheel, a bread rack, a horse, a hay
rack, a saddle, a forge, a quenching barrel, a bath pool) and a market, an arena and a theatre (a produce stall, a
training dummy, an archery target, a stage, rows of seats, a podium, a crypt entrance). Any world also has the sea floor (coral, kelp, an anemone, a giant clam, a shipwreck, bubbles; a sea floor ground), the
sky (clouds, a floating island, an airship, a hot-air balloon, a mooring mast) and a nomads' camp (a yurt, a camel, a pot on
a tripod, drying hides, sheep); a steampunk workshop (gears, a steam boiler, an automaton, a Tesla coil, a telescope,
pressure gauges) is in every world but the wasteland and modern, and a pirates' cove (a treasure hoard, the Jolly Roger, a
plank, a chart table, a parrot, a rope bridge) in fantasy and gothic horror. Any world has wonders of nature (a
waterfall, a cliff edge, a crystal cluster, a giant mushroom, glowing mushrooms, lily pads, driftwood), the north (an igloo, a sled, blocks of ice, snowdrifts, a runestone,
an ice hole) and a library and a bank (bookcases, a globe, scrolls, a safe, scales, a vault door).

Your own pictures go on the map too: put them into the «assets» folder of the library (the folder button under «My
assets» in the palette opens it). Folders become groups, a name like «Kiln_Stone_B1_2x3.png» says the thing, its
variant and its size in cells (none — one cell); variants of one thing are one item of the palette with a choice of
variant or a random one each time. Thousands of pictures are fine: the groups stay folded until opened, the search finds
a thing by name, and a map loads only the pictures it uses. A picture goes anywhere — on water, over a wall — and turns
with its size. Full backups take the assets only together with pictures and music.
A folder of assets can go to another GM as one file: the box button under «My assets» opens «Packs of assets» — «Save as a
pack…» writes the folder into a «.sgassets» file with its name, author and license, «Install a pack…» puts such a file into
the library as a folder of its own. A newer release of the same pack replaces the old one (that goes to the library's
trash). The same window publishes a pack in the Community (a repository with service 0.10.0 or later), and the Community's
«Map assets» installs and updates packs. Share only pictures you may share.

**Wilderness encounter** (D&D, Tools → Wilderness encounter): forest, field, shore, swamp or a town quarter, the party's level and size
and the difficulty → a scene (ambush, roadblock, lair ahead, pursuit, surrounded, chance meeting) with what the foes want,
a complication and what the ground means at the table. Foes are SRD creatures of that place, a group or a leader with
followers, matched to the 2024 encounter budget. "To Maps" adds a small map with the heroes and the foes as tokens: the
heroes' place is open and the fog hides the rest. Each part can be rerolled; send the foes to an encounter preset, copy,
or save to the journal.

**Trap generator** (D&D, Tools → Trap generator): the heroes' level, severity (setback, dangerous, deadly), kind
(mechanical, magical) and place (corridor, door, room, treasure) → a trap ready to run: the mechanism with its save or
attack and its damage by the SRD tables, what sets it off, how to notice and disarm it, how the locals go past it, a
complication and who set it. A button rolls the damage or the attack into the roll log. Each part can be rerolled;
copy or to the journal (with rollable dice).

**Magic item generator** (Tools → Magic item generator): kind (weapon, armour, jewellery, wand or staff, clothing, a
wondrous thing) and power (curio, minor, major, legendary) → a name, the look, a minor property, who made it and what
happened to it, a quirk and sometimes a curse. In D&D adventures a minor, major or legendary item stands on an SRD
item of that rarity from the compendium (of the same kind when there is one; a link to its entry). Each part can be
rerolled; copy, to the journal or to Telegram (without the curse).

**Shop generator** (Tools → Shop generator): a general store, a smith, an alchemist, a magic shop, books and maps or
an antiques dealer, poor, modest or wealthy → name and owner (from the NPC generator), the look inside and a quirk,
goods with prices and stock, and a hook. Ordinary goods are priced by the SRD equipment tables; in D&D adventures the
magic shop sells compendium items at their SRD value (consumables at half), and the names open their entries;
elsewhere it sells curiosities and prices are hidden. Copy, to the journal or to Telegram (without the hook).

**Settlement generator** (Tools → Settlement generator): a hamlet, a village, a town or a city (or random) → name,
population and peoples, who rules and the defences, a first impression to read aloud, what it is known for, places
(with a tavern named by the tavern generator), notable people (from the NPC generator) and a trouble to start an
adventure. Each part can be rerolled or pinned; to the journal or copy.

**Adventure hooks** (Tools → Adventure hooks): a theme (mystery, monster hunt, intrigue, exploration, rescue — or
random) → who asks the heroes and how (the patron comes from the NPC generator), the task with a deadline and what is at
stake, where, who stands in the way, a twist and the reward. Each part can be rerolled or pinned; to the journal or copy.

**Ships** (Tools → Ships): a ship in port or at sea — what she is (from a fishing smack to a galleon) and her name, the
captain (from the NPC generator), the crew by her size and their mood, the cargo, what is odd about her, her secret and
her trouble. **Guilds and cults** (Tools → Guilds and cults): a guild of the city — its trade and name, the leader,
where it meets, what it wants, its custom, rival, secret and sign, and what it can offer the heroes — or a cult: whom
it serves, its leader and public face, the rite, the sign, who joins, its goal, secret and the omens the heroes may
notice first. Both like the hooks: parts rerolled or pinned, to the journal or copy; in D&D and Pathfinder from the
start, in a system pack — when it turns them on (system builder → Features).

**Riddles and puzzles** (Tools → Riddles and puzzles, any system): a kind and a difficulty → a trial for a door, a
chest or a guardian. A riddle (ours, with two hints); a cipher (mirror writing, letter numbers, a shifted or reversed
alphabet) with a hint at the key in the world; an order puzzle — statues in niches, books on a shelf, rune stones,
levers or bells and a few carved lines; caskets with inscriptions where only one tells the truth (or only one lies);
tiles — a mosaic with fallen pieces (no sign twice in a row or a column, spare tiles among the fallen), a path over
signed tiles stepping on the signs in a given order, or slabs that turn over with their neighbours until all are light
(click them on the picture as the players step — they turn over for you too).
“Show to players” puts the puzzle on the players’ screen (tiles — as a canvas, the rest — as a note), and with tiles
the GM plays along: presses a slab, puts a fallen tile into a hole (a click cycles the signs), clicks the tiles the
heroes step on (footprints; the GM sees at once if a step was wrong) — the players see each move at once. Everything but riddles and ciphers is
built anew each time and always has exactly one solution (the switches — the fewest presses), with no needless clue;
tile puzzles are drawn and go to the players as a canvas. Where it
stands, what happens if the heroes get it wrong and if they solve it; hints open one by one, the answer stays hidden
until asked. To the journal, copy, or as a handout note — what the players see, without the answer.

**Weather generator** (Tools → Weather generator): terrain (forest, plains, city, coast, mountains, swamp, jungle,
desert, arctic, underground), season and 1, 3 or 7 days → for each day the sky, rain or snow (sleet, sandstorm,
thunderstorm), wind and temperature (°F and °C), a line to read aloud and, rarely, something unusual (northern lights,
a waterspout, a mirage…). Days follow each other: rain tends to last, the temperature drifts. In D&D adventures — the
SRD weather rules that apply (extreme cold and heat, strong wind, heavy precipitation, fog). Copy, to the journal, or
straight to the players in Telegram (without the rules).

**NPC generator** (Tools → NPC generator): race or human people (or random; a human is from one of the peoples half of the time), gender, importance (common to unique) → name, trade,
appearance, character, manner of speech, what they want, what they hide and what they carry; important NPCs get a
nickname or an epithet, fame and sometimes a magic trinket. Reroll or pin any part; recent NPCs stay in the history.
"Create card" opens a new NPC card in the editor with the name, description and notes filled; "To journal" and "Copy"
as with taverns. Names come from the name generator's lists.

**Tavern generator** (Tools → Tavern generator): type (tavern, inn, roadside inn, harbor dive, hidden den, wine house),
wealth (squalid to aristocratic — prices follow the SRD food, drink and lodging table), crowd, lodging and wonders.
The result: name and sign, a read-aloud description, the owner (name, trait, catchphrase, secret), staff, patrons
with what they're doing and their secrets, a menu with prices (what is served follows the wealth and the kind of place:
no rotgut in a rich house, fish at the harbor, wine at the wine house; "Menu as a handout" makes a note in the
handouts folder — chalk on a board in a den, vellum among the rich), rooms and services, an event of the evening that uses
the tavern's own people, rumors, a request and the tavern's secret. Any part can be rerolled or pinned ("Reroll
unpinned" keeps the pinned ones); "To journal" saves the tavern as a note of the current adventure (the description
as a read-aloud quote, rumors as tasks to tick off), "Copy" — the same text. Names come from the name generator's
lists, including your own.

A picture opened large (double-click) can be copied to the clipboard: the "Copy" button or ⌘C / Ctrl+C.

**Telegram**: pictures, notes, compendium entries and messages can go to the players through your own bot. Create a
bot with @BotFather (/newbot) and paste its token into ⌘, → Telegram (the token stays on this computer, encrypted; the
app talks to Telegram directly, with no server of its own). Players write /start to the bot; for the group chat, add the
bot to the group — chats appear in the settings turned off: turn on only your own and label whose player each one is.
To send: the "Telegram" button on a picture or note tile (a note goes as a large picture, as the players see it), the
paper plane in the note editor and on a compendium entry (as text), the paper plane in the Handouts block of the right
panel — what the players see right now, Tools → Message to the players — your own text. The send dialog asks
whom: the group chat and/or players privately.

Answers come back: what players write in an enabled chat (text, photos, stickers; voice messages and files — as a
note to open them in Telegram) appears in Tools → Message to the players as a conversation, next to what the app
sent, pictures included. A new message shows a toast in the corner (a click opens the conversation) and a count on
the tool. Pick a chat on the right to write to it straight away; ↩ on a message — a reply to it. Enter sends,
Shift+Enter — a new line (or ⌘Enter sends — ⌘, → Telegram). Formatting with Telegram Desktop's keys: **bold** ⌘B,
*italic* ⌘I, __underlined__ ⌘U, ~~struck~~ ⌘⇧X, `monospace` ⌘⇧M, ||spoiler|| ⌘⇧P (hidden until tapped); «- » lists,
«> » quotes.

**About** (⌘, → About, or the app menu): the version, the project's links (GitHub, report a problem, releases), the
license (GPL-3.0-or-later, no warranty) and the credits of the material by other authors the app includes. The app
menu is in the interface language; Help leads to the project's pages.

**Tables** (⌘, → Telegram → Tables): a table is the people who play together, so one adventure can be run for several
tables. Give each chat its table; in the conversation pick the table you play at now (above the chats) — the chats,
the send dialog, unread counts and toasts show only its chats and those of no table. An adventure remembers the table
it was last played with and picks it when you switch to it. A picture can be pasted (⌘V), dropped onto the box or
attached with the button — the text goes as its caption. Your own messages can be deleted for everyone (Telegram
allows it for 48 hours); any message can be hidden in the app. In a group the bot sees only replies to its
messages and mentions of it — to see everything, turn its privacy off: @BotFather → /setprivacy → Disable. The
conversation is kept on this computer (`<app data>/telegram`, the last 300 messages); the bin clears it in the app
only.

**Schedule** (Tools → Schedule): your games — date and time, length, a repeat (every week or every two, until a
day, with skipped ones), the table, the adventure and its plan (a journal note), the place (an address or a link to
the online room). The announcement has optional lines — each goes only when filled: a picture on top, the kind of game
(one-shot, campaign, session) with its title, players, price, GM, system (from the adventure), characters' level and a
description (with formatting); the editor shows a preview. The bot announces a game to its table with "Join /
Reserve / Can't" buttons (one per row); answers show under the game and in the announcement itself, one list for the
game whatever chat a player answers in. "Seats for players" (empty — the top number of "Players": "4–5" means 5) limits who takes part: once they are taken, the first
button says "No seats left" and pressing it explains that the reserve is open; when a player cancels, the bot writes
to everyone in the reserve (those who never wrote to the bot are mentioned under the announcement instead). The bot
answers while the app is open: presses made while it is closed are taken when it starts (Telegram keeps them a day). Changed the game
after announcing it? The game shows "The announcement is out of date: Address…" — "Update the announcement" edits the
sent message, "Update and tell the players" also replies to it with what changed. A moved time takes the answers
along. It reminds the table a day and two hours before (while the app is open — a
reminder whose time came while it was closed goes when it opens). "Start the game" switches to the adventure and the
table, pins the plan and opens the scenes. The schedule is common to all vaults
(`<app data>/schedule.json`).

**Timer** (Tools → Timer): an hourglass or digits on the player screen — top right, bottom right or large in the
center, with a caption ("While the torch burns"). Presets from 30 seconds to 30 minutes or your own time. When time
runs out, the timer flashes "Time's up!" and the GM hears a chime (on the music output device). Pause, ±1 minute,
"hide from players" and "remove" — there and in the right panel. For the GM alone — a bar at the top of the GM window:
"When time is up" (the default) or "Always" (the time left in sight while the timer runs, yellow in the last minute);
the players neither see nor hear it.

**Game time** (a block in the right panel): the day and the time in the game world, each adventure its own. Steps
+10 minutes, +1 hour, +8 hours (a long rest) and "Until morning" (6:00); a right click on a step — back; a click on the
time sets the day and the time by hand. The eye shows the players "Day 3, evening" in the chosen corner — the day and
the part of the day, without the minutes. Mausritter adventures have their own exploration clock instead.

The calendar button of the block gives the adventure a **calendar of its world**: months of their own length, a week, the
year and reckoning of day 1, moons with their cycles and holidays — written as text, a line a month («Frostmoot | 30»,
«January / января | 31» where a date wants another form), from a sample (fantasy with two moons, our Earth, simple).
Then the block shows the date, the weekday, the moon phases and a holiday, and the players see «15 Thawing 1012 AF,
morning» with the moons. «Start over» keeps the calendar; it goes with the adventure into a file and the trash.

**Point buy** (Tools → Point buy): 27 points, 8 to 15 before bonuses (the budget and limits can be changed for house
rules), the cost, total and modifier of each ability, the standard array in one click. Bonuses — from the background
(2024: +2/+1 or +1/+1/+1), from the race (2014: race → subrace, for example "Halfling → Lightfoot"; the SRD races are
built in) or your own. "Custom races and subraces": a new race, or a subrace for any race including the built-in ones
("Elf → Wood"), with bonuses and "+1 of choice"; stored in the library — shared by all campaigns. "Check a character"
takes the final scores from a player's sheet, works out the bonuses itself and says whether the spread is legal and
how many points are spent, or what is broken; level increases and feats go into "Other".

**Reshape a stat block** (Tools → Reshape a stat block, "Reshape…" on any D&D card, or "+" → "From another
stat block…" in Cards): a creature's stat block as the
base — the headman from a commoner, a dwarf from a guard. Templates: age (child, elder), build (frail or brawny), role
(leader, seasoned fighter, skulker, healer, sage), people (human, dwarf, elf, halfling, gnome, orc, tiefling, dragonborn; age — only for humanoids, a people — only for those without one of their own: a goblin or a kobold stays what it is) — abilities, size, speed, darkvision,
resistances, traits and the language; abilities can be changed by hand on top; an attack can be swapped for an SRD
weapon, renamed with the same numbers (a frying pan with a club's stats) or dropped ("No weapon"), more weapons
added (as attacks or only carried) and other things written into the gear; your own weapons ("Own weapons…": dice, any
SRD damage type, melee or ranged, finesse, reach, thrown range, two hands, a magic +1…+3 and more damage of another type —
a flame tongue's 2d6 fire) are kept in the library for all campaigns and picked like the SRD ones; (the new attack is written in the card's language and edition, and its name follows into the multiattack and
gear); "Power" makes it stronger or weaker — another CR: the proficiency bonus by the rules, and AC, hit
points, attacks, damage and save DCs move as much as a typical creature's of that CR do (our own table: the medians of
the SRD creatures, smoothed). The numbers that follow the abilities are recounted: saves, skills, passive Perception, initiative, hit points
(the hit die by size), AC by the armour worn, attack rolls, damage and save DCs in the texts of the blocks. On the right
— the stat block as it comes out and the list of what changed; "Create card" opens it in the editor ("Based on: …" in
the notes). Under a portrait without a card in Characters, "Create card" → "From another stat block…" opens the tool
for that portrait ("Blank" — as before): the card goes next to it, with its name and picture. Texts of traits and actions are not rewritten.
"Mine" — the GM's own templates ("Cultist of the Sea God": cold resistance, swimming, a trait, Aquan): abilities, size,
speeds, darkvision, resistances and immunities, save and skill proficiencies, traits, actions and reactions, a
language and a subtype. "This is a people" puts a template with the peoples (a tabaxi): one at a time, for a humanoid without a people, and a
card of that people can become another one and back. The others go together with any templates and fit any creature; stored in the library
(`reshape-templates.json`) — common to all campaigns.

## Maps

**Tactics on images and video maps**

- In Tactics, drag a ruler, circle or 60° cone. Distances and radii use straight-line grid units even with the grid hidden. Share templates displays all completed measurements and templates to players.
- Draw walls with gaps for doorways. Connect the endpoints with Door, then click the door with the same tool to open or close it. Walls and closed doors block sight and light. The GM can still move tokens across them.
- Place a visible party token, reveal the relevant area of manual fog and enable Party vision. Players see the combined fields of view of their heroes. Without visible party tokens the map goes dark. Explicitly shared pins remain visible.
- Enable Night, choose Light, pick a colour and drag from the source to the edge of its radius.
- Under Effects, open Local effects and choose fire, a cloud or a magic barrier. Drag a circle from its centre. For a square enter its side, for a rectangle enter width and height in cells, then click to place it. Try a 6 × 1 rectangle for a narrow magic barrier. Darkness has rolling smoke over an opaque base. Tokens remain visible above it. On a 5-foot grid, 3 × 3 cells cover 15 × 15 feet. Enable the square grid to snap to cells. Choose Poison, Darkness or a custom cloud colour. Drag the centre dot to move an effect. Click it to select an effect for removal or recolouring. Use Delete selected, press Delete or right-click the area to remove it. These effects do not block vision or deal damage.
- Each map keeps its own markings. Click a line or centre with Eraser to delete an object. Remove last deletes the most recently added object. Instant movement disables token animation on the player display.

**Effects on images and video maps.** Open Effects and select rain, snow, mist, a thunderstorm, a sandstorm, falling leaves, embers, fireflies or an arcane vortex.
Embers have optional campfire audio. Fireflies glow silently.
Thunderstorms include flashes of light. Choose Rain for precipitation without flashes.
Adjust intensity and wind direction, with calm at the center. Combine effects on an image or video, for example rain and an arcane vortex.
Adjust each intensity separately. Click again to remove one effect or choose Clear to disable all.
Fog of war hides both the video and the effects in concealed areas. Each map remembers its weather, and changes go live when the map is on screen.
Saving a scene captures the weather with the map. To update it, capture the map again in the scene editor. Older scenes keep the current weather.
Wind steers sandstorms and falling leaves. Sound adds desert wind or wind in the trees.
Click the Portal color swatch to change the glow. The circular arrow restores the original colors.
Choose Add portal and click the map to place up to 12 portals. Only the GM sees their numbers.
Each row has separate color, size, sound and delete controls. To move one, select Place vortex and click the map. Esc cancels placement.
Intensity adjusts the radius. Sound adds whistling wind. The vortex stays anchored when you pan or zoom.
Pausing the video leaves the weather running. Turn on Sound for rain, thunderstorms or winter wind during snowfall.
Each audible effect on the displayed map contributes a loop to Ambience. Its level follows intensity and the ambience volume.
A matching manual loop keeps its own level and plays only once.
Use fog of war to conceal areas from players. Mist is only a visual effect.

**Effect-free areas.** In Effects choose Effect-free areas and mark roofs or rooms with a rectangle or brush.
Only the GM sees the turquoise shading while editing. Restore effects with the eraser or undo a step with Ctrl+Z (⌘Z on Mac).
Select the hand to preview. All scenes on this map share the same exclusions. They hide weather and portals. Local effects remain visible.
Fog of war and sound are independent.

**Import a YouTube map.** Choose YouTube in the Maps sidebar. Paste a video link and set a start time
and loop length in seconds (5–120, default 30). Playlist and timestamp parameters are ignored.
The importer reads an extra second for a crossfade and shortens the loop near the end of the video.
The result is a silent local WebM in the maps folder (up to 1080p, 30 fps), playable offline.
Use videos you have permission to download. Check redistribution rights before publishing a map.

Install current yt-dlp and FFmpeg with libvpx-vp9 and xfade on PATH and restart the app.
On macOS the app also checks /opt/homebrew/bin and /usr/local/bin. Private videos and live streams
are unsupported. YouTube changes may require updating yt-dlp.

Drop a local MP4 or WebM file onto Maps or Backgrounds. Videos loop silently by default. Once a video is on screen,
use its controls in the Player display panel to pause, resume, restart or change the volume. Sound plays once from
the control window. Choose a fixed camera for maps so that the grid, pins, tokens and fog stay aligned. Scenes
remember the file. Publishing an adventure includes its video files, so check sizes and sharing rights first.

Images and videos from map folders also appear in Files. The toolbar has two rows: the top one picks a
section — Fog, Players' view, Grid, Tokens, Pins — and the row under it holds that section's tools and settings (the
hand that moves the map is in every section; space or the middle button work too).

- **Fog** — reveal and hide with a brush or a rectangle, brush size, ⌘Z — undo, "Reveal all" / "Hide all".
- **Players' view** — what part of the map the players see: "Whole map", a frame (drag it to move; its edges and corners resize it, keeping the
  proportions of the players' screen), or "Like mine". "Like mine" stays pressed: while it is on, the players follow every move and zoom of your map — handy to set
  the picture up on the player screen before the game. Press it again to let go.
- **Grid** — no grid, squares or hexes (pointy or flat top) — icons; cells across the map, line width, opacity and colour, and
  the shift tool: cell count and offset fit the grid to the one drawn on the map; on hexes tokens stand in the centre
  of a hex.

For the players the fog is opaque with a soft edge, and the view glides when it changes. Fog and view are saved per
map: a map can be prepared in advance.

**Pins**: the pin tool puts a marker on the map — a title, a color, an icon (tavern, temple, shop, danger…) and a
note for yourself ("Borin the smith — the headman's brother"). Cards can be attached to a pin (the innkeeper, the
guard) — they open from the pin on the side. Pins can be dragged; the list of all the map's pins — "List" in the Pins section; whether new pins go to the players at once — the button next to it.
The players see only the pins the GM has shown them (the title, without the note) — even under fog: for example, when
the heroes have learned where the temple is. Pin size for the players — in the Maps settings.

**Tokens**: The Tokens section: "From combat" puts the participants of the current combat from Initiative on the map, "Party" —
the adventure's heroes, search — any card (an NPC, a monster) without a combat. New tokens take free cells in the middle
of what the players see. A token from combat takes its portrait, side (the outline color), turn (a white glow), wounds
and "hidden"; a defeated one turns grey. A hero's token already on the map isn't duplicated by "From combat" but linked
to the participant. Move them with the token tool or by hand; with the grid on, a token snaps to cells; size —
1×1…4×4, the overall token scale of the map — the "Size" slider; "List" opens the map's tokens and the search by card. Tokens lie under the fog: the players
don't see them in the unrevealed part. Layer order on the player screen: background, map, portraits.

## Scenes

A saved set of background, map, portraits, handout, music and ambience ("Tavern", "Combat!"). Set up the player
screen, save it as a scene, and during the game switch it on with one button in the right panel or ⌘1…⌘9. A scene
can include only some parts: for example, "Combat!" changes only the music and the map. A playing playlist doesn't
restart. A scene can also be created empty ("Empty" in the Scenes tab): switching it on changes nothing on screen, and
its tray in the right panel can be filled in advance. The ↻ button of a part takes it from the screen and checks it.

**The right panel "Player screen"**: blocks collapse with a click on the title. Empty blocks (nothing shown and the
tray is empty) are folded into one line: "Maps · none", "Music · silence". A folded block with something in it is
marked with a dot.

**The tray**: the Backgrounds, Handouts, Characters, Maps, Music and Initiative blocks hold what you need at hand. A
click on a tile puts it on the player screen, another click removes it; what's on screen has a frame with an eye
(several portraits can be on screen, one background, map and handout each). The tray fills three ways: everything put
on screen (from any tab) lands in it by itself; a tile can be dragged from a tab (or a map from the map list) onto a
block; "+" opens a file picker where several can be checked. The cross on a tile removes it from the tray but not from
the screen; in Music and Ambience the cross also takes the playlist out of the player and stops the loop. On a scene
switch, what the previous scene had and the new one doesn't (portraits, handout, music, ambience) goes away. Tiles show only the tray; what's on screen but not in it (say, left over from the previous scene) is a
separate "On screen: …" line with "to the tray" and "remove from screen" buttons. Every scene has its own tray (a new
scene starts it from its contents): you can stock a scene in advance and bring things out as needed during the game
without switching tabs. While no scene is on, the tray belongs to the adventure; it travels with the adventure (one
file, trash). "Save current" (+ in the Scenes block) takes into the new scene both what's on screen and the whole
tray: stock the panel and save it as a scene. It asks for a name first (Enter — save, Esc — cancel); rename a scene by
double-clicking it. Tiles and tray lines are reordered by dragging. The cross on the active scene leaves it: nothing
changes on screen, and the panel shows the adventure's tray again (for example, to put together the next scene).

Music in the tray is playlists (folders) and single tracks: a click plays (a track — on a loop), a click on the
playing one pauses. For example: in the tower — the tower theme, on the second floor — "Combat". The star on a line
(while a scene is on) marks the scene's main music: it starts with the scene; another click on the star — the scene
doesn't change the music. Ambience (a block of its own, between Music and Sounds) is looped sound over the music (rain, tavern): a
click turns it on and off. Sounds are a block of their own: one-shot effects on a button (the lever was pulled —
thunder); a click plays the sound once over the music, on the same output device; there too — sound volume and "stop
all". Any audio file in Files can be played as a sound. Basic sounds are built in — in the "+" window they come first,
by groups: 90 effects (combat — swords, bow, cannon, war horn, bugle, march; magic — spell, chimes, fey, burst of flame, gong;
creatures — monster and dragon roar, werewolf, farm animals, donkey, cat, bats, rats, crows, owl; people and town — bells,
coins, dice, a swig from a flask, snoring, a burp, applause, children and ogre laughter, knock, glasses, gavel, drum roll, fireworks; eerie — ghost, undead, mad and
witch laughter, whisper, chains, heartbeat; doors and things, a key in a lock; nature — thunder, rocks, splash, steps in leaves and snow, twigs) and 38
ambience loops (outdoors — forest, campfire, sea, swamp, stream, mountain torrent, pond, countryside, farm field,
cicadas, dawn chorus, nightingales; weather — rain, rain on a tent, thunderstorm, storm outside, winds; places — tavern, market, crowd in the square, farm, harbour, smithy, hearth, temple; dark places —
cave, crypt, haunted house, eerie forest, underground river, dripping water, torch, bubbling cauldron). Sources and licenses —
`resources/sounds/README.md`. Combats in the tray are prepared encounters: a click starts that combat instead of the
running one (heroes added by hand stay) and opens Initiative (roll initiative), the running combat is highlighted, a
second click turns it off with all its participants. So the "Tower" scene can have both "Rats" and "Goblins" ready —
you start the one you need. Notes in the tray are small sheets, compendium entries with a picture — the picture.

When tabs don't fit, they shrink (the current one's title is always visible), and then the tab strip scrolls with the
wheel. A tab closes with the middle mouse button.

## Initiative

Combat participants with initiative, hit points, AC and D&D 5e conditions, "Roll for NPCs" (d20 + bonus), rounds,
damage and healing by typing "7" / "+5". Defeated enemies skip their turn. The players see a turn-order strip with
portraits and conditions on top, without hit point numbers; hidden ones (an ambush) aren't shown. The portrait outline
is the side: party gold, ally blue, neutral grey, enemy red; a portrait turns red as it takes wounds, the defeated stay
on the strip in grey (someone may revive them). The strip can sit at the top, bottom, left or right and change its size
right in the tracker header; names and wounds — in the Initiative settings. If the players can't judge some creature's
state, its wounds are hidden with the heart button in its row (the general setting doesn't change). A character with a
portrait can be added with the "to initiative" button on the picture's tile.

**Quick add** right in the tracker: start typing a name — cards of the adventure (monsters, NPCs, party), the library
and the SRD appear; picking one adds the creature with hit points, AC and pictures (×N — several at once).

The first time you click **Party**, select the heroes for this adventure. Heroes without portraits are selectable too.
Later clicks add only missing members. Use the button next to **Party** to change the roster. Removing someone from
the roster keeps them in the current fight. Maps and Fate point counters also use the saved roster.

Search by the original name or a translation. Both `Goblin` and `Гоблин` find the same creature.
Click a suggestion or use the arrow keys and Enter to add the bestiary's preferred language version.
If a translation is missing, the tracker uses the original. Select All languages to pick a specific version.
Press Escape to enter a name manually.

**Prepared encounters** (the Initiative side panel): a combat can be prepared in advance — "Rats in the Tower", "Crows
in the Field" — and when it happens, press "To combat": the participants join the current combat, the party stays. An
encounter belongs to an adventure and is kept (the fight can be repeated); the current combat can be saved as an
encounter.

## Sheets on phones

Players can open their own character in a phone's browser: no app, no account. Everyone only needs to be on the same
network as the GM's computer (the Wi-Fi of the room, or one shared from the laptop). In the right panel → Sheets on
phones, turn on "Open to the local network" and click a character: a player scans the QR code with the camera (← →
go to the next character). The link works from game to game; "New link" (also in the right-click menu) replaces it.
Before the game, "Codes on the player screen" puts the whole party's codes on the TV at once: everyone scans their own,
and a character whose phone has opened the sheet gets a tick. The same button takes them away.

Use Sections at the bottom of the sheet to jump to a section or Search to look up a skill value without rolling.
The list follows the character’s game system. The sheet uses the adventure or app theme by default. Players can
choose a theme for their browser under Theme and switch back with Follow GM.

**D&D features.** In the character editor, choose Features → Add feature. Set the origin, name, description and optional use limit. Save the card to share the count between the GM and the player. On the Features tab, tap a name for details, − to spend a use or + to restore it. Search covers names and descriptions. Imported headings and bold names at the start of lines become expandable entries.

Scrying Glass counts are independent of LSS resources. Changing a resource in LSS requires an active connection with write access and, on a phone, permission from the GM for that link. The available controls depend on the sheet permissions.

**D&D equipment on phones.** Select a denomination in the Scrying Glass wallet, enter an amount and tap − or +. The GM and player share one wallet. A new wallet starts with the amounts reported by LSS.
Purchases and loot stay in Scrying Glass. If a later edit in LSS creates a discrepancy, the GM can choose
Keep current amounts or Use these amounts. To change the balance in LSS, open the sheet there.

Scrying Glass stores inventory locally even when LSS is connected. Use − and + to change quantities. Tap a name with a book icon or select an item in search to read its description. The In bag / Equipped toggle tracks gear without recalculating stats. Imported equipment text remains in the notes.

**D&D concentration.** Before taking damage, click the focus icon in the initiative tracker’s Conditions column.
The icon stays highlighted while concentrating, including after a restart.
After a hit the GM and the player on their phone see the Constitution save DC. After rolling at the table, choose
Success or Failure in the prompt below the combatant. Multiple hits queue separate checks. Failure, zero HP or
incapacitation ends concentration. The marker stays in Scrying Glass for linked sheets. If only
temporary HP change directly in LSS, the tracker cannot distinguish damage from a manual edit.

**D&D inspiration.** Click the star beside a party hero in the tracker or on the GM’s character sheet
to grant or spend inspiration. Players see their star on their phones. For linked sheets, changes
stay in Scrying Glass until inspiration changes in LSS.

**D&D death saves.** At zero HP, a party hero gets two rows of marks in the initiative tracker.
Select the number of successes (✓) or failures (×). Click the last mark again to undo it. Three successes
show Stable and three failures show Dead. Regaining HP clears the marks. Temporary HP leave them in place.
With LSS commands enabled, the tracker shows the sheet’s counters. GM edits stay in Scrying Glass
until those counters change in LSS.

Below zero shows the damage left over from a single hit after temporary and current HP are spent.
If the remainder meets or exceeds maximum HP, the tracker marks three failures and shows Instant death.
An ordinary hit at zero HP adds one failure. Mark the second failure for a critical hit manually.
Excess damage never accumulates and healing starts at zero. For LSS, this calculation requires confirmed
damage entered through Scrying Glass. A change to HP alone on the external sheet cannot reveal the amount.

**D&D rests.** Choose a short or long rest below HP on a local sheet. For a short rest, enter HP regained
or a roll such as `1d8`, `2к4` or `3д10` in Add HP. Scrying Glass shows each die and uses the displayed sum without
bonuses when you confirm. Optionally enter Hit Dice spent. Leave that field blank to keep the pool unchanged.
Multiclass characters share one pool and choose the physical dice themselves.
A long rest restores HP and spell slots, clears temporary HP and restores Hit Dice (half the total,
rounded down with a minimum of one in 2014, all in 2024). Choose recovery when editing a limited-use
feature. Existing features default to manual recovery.

Under Characters choose Party rest, select heroes from the party folder and review the preview.
Choose how to enter healing separately for each hero.
Local and LSS heroes can rest together. Select LSS resources to refill individually since counters can include supplies.
On a long rest you can also reduce exhaustion by one level. Scrying Glass sends supported changes to LSS and reports
the result of each action. Mark Hit Dice and spell slots manually in LSS. The GM handles elapsed time separately.

**D&D spells on phones.** Tap a spell with a book icon or select it in search to read its compendium entry. On local sheets, − spends a slot and + restores it. Confirm a long rest to recover all slots. Linked sheets show regular and Pact Magic slots separately. Change their marks in LSS.

**D&D and LSS.** The same QR code shows the linked character's current sheet without a separate login.
Modifiers, HP, conditions, spells and resources follow LSS even outside combat. During a temporary
outage the phone marks the last received values as stale. LSS slots are read-only. Pause the link to
return to local tracking. Inventory, advancement drafts and turn notifications stay in Scrying Glass.

To let a player update LSS, enable LSS commands in Characters and open the editable sheet in LSS.
Turn on local access, then check “Allow LSS edits via this link” under their name in Sheets on phones.
Everyone with that link can directly change HP, temporary HP, conditions, exhaustion and
resources, including outside combat. Generate a new link first if the old one was shared. Edits are off
by default. Replacing the link, stopping local access or losing the room connection clears permission.

The phone shows the sheet of that character and, during a fight, hit points, conditions, the round and "Your turn!",
updated the moment you change them in the tracker. Nothing else leaves your computer: not your notes, other
characters, or hidden enemies. A tap on a spell or a condition shows its description from the compendium, your own
spells included: only what this sheet names, so players cannot browse your entries. Rolls from the sheet also land in your roll log, with a phone mark. In D&D a player marks spent spell slots right on the sheet
and restores them with "Long rest"; you see the same boxes on the card and can change them too. Spent slots are kept
in the vault, apart from the sheet, so importing the character again does not touch them. A system pack can do the same: in the system builder, a track, dots or a number can be "Marked at the table" by the
player and the GM or by the GM only, and the Tracker step adds resets such as a rest or a new day. Everything else is read only. The first time, the system may ask whether the app can accept connections: allow it. The sheets work while
the switch is on and the app is open.

Any character's sheet can also go on the player screen: the monitor button on the card ("Show the sheet on the player
screen") shows it like a handout, in any system, the GM's own packs too. The sheet fits the screen by itself, shows
what is spent at the table and follows your edits; the × in the right panel → Handouts or the same button removes it.

## Cards

The Cards tab (bestiary): monsters and NPCs with a stat block, party characters with a sheet. All monsters of SRD 5.1
(the 2014 edition) and SRD 5.2.1 (the 2024 edition) are built in, in English and Russian. Search finds a monster in any
language ("гоблин" finds the Goblin too); filters — by edition, language and place. A monster can be added to
initiative as a batch: hit points, AC and the initiative bonus are filled in, hit points can be rolled by the formula;
from the tracker the stat block opens with one button. If a card has several pictures, they are dealt out in turn: four
bandits and four portraits — each gets their own. A participant's picture can be changed in the tracker: click their
portrait and pick another of the card's pictures.

An **NPC** is the same card but lying in a characters folder next to its portrait. In the Characters tab a portrait
with a card shows its stat block and a "to initiative" button below, a portrait without one — "Create card". The card
stores its side in combat (NPCs are allies by default, monsters — enemies); the side can be changed when adding and
right in the tracker. Below the portraits the Characters tab lists the current adventure's monsters (cards from its
monsters folders and shared ones): handy to add them to a combat in the right numbers, open the stat block and show
the portrait to the players.

**Portraits** are added right on the card page ("+" next to the portrait): from the vault, the clipboard or the disk.
This way a built-in monster can get a portrait too — it is stored in the library and shared by all of the card's
languages.

**Player characters** are cards with a D&D character sheet (abilities, skills, attacks, spells, features, equipment,
personality) in the adventure's party folder; in combat — the "party" side. The sheet is a reference for the GM, the
players don't see it. A character can be imported from Long Story Short: export the sheet to JSON, then "Import
character…" in the Characters tab (it goes to the current adventure's party folder) or "Import from file…" in the "+"
menu of the Cards tab: the avatar becomes the portrait.

**Long Story Short.** Open Characters in a D&D 5e adventure. The Long Story Short panel offers two choices.

- “Import a copy…” saves a sheet from your account or a link. Use “Import character…” for JSON files and the clipboard.
- “Connect room” shows live changes during play. The room recognises existing characters by LSS ID in the same adventure and D&D edition.

On a character sheet in the current adventure, choose **Connect LSS** and approve access in your browser.
For a local card, select an available room character and choose **Link**. Imported sheets match by ID.
Pausing or unlinking affects only that sheet. Enabling commands applies to the whole room.

**Live LSS room.** In Characters or on a character sheet, choose the room access mode.
“Read only” is the default. Choose “Read and send commands” to request both permissions at once
for the whole room. Choose “Connect room” or “Connect LSS” on the sheet. Approve access in the browser
and return to Scrying Glass. Click “Copy code” and share it with players. They enter it
under Portrait → Room in their LSS sheet.

Choose “Create party card” or link an existing character card of the same edition in this adventure.
Pause or resume sync for individual cards. Unlink stops room updates while keeping the card and its import source.
Importing the same ID again lets you review changes without reconnecting the sheet. Use “Reconnect card” to resume
live updates. An additional copy created during reimport stays local.

New cards save the available snapshot and a portrait when available. The GM sees live abilities, saves, skills,
attacks, prepared spells and resources. A paused link, stale snapshot or lost connection shows the saved sheet.
Editing opens the local version. Changes to ability scores such as Strength stay local.
Live updates leave the card file, GM notes and inventory untouched.

On the GM sheet, **Data sources and permissions** lists the commands available for this character and compares
core stats with the saved copy. **LSS** marks room values and **SG** marks local or calculated values.
The sheet falls back to the saved copy if the connection drops.

The LSS account is used for imports, the Grimoire and built-in sheets. Room reading only requires browser approval.
“Session saved” means a local session exists. Choose “Check sign-in” to verify it with LSS or “Sign in to LSS” if needed.

In read-only mode the initiative tracker uses local HP. You can later choose “Enable LSS commands”
to use the sheet's HP for a linked party member appearing once in combat.

**Sync overview** shows each character’s connection, access and time since the last current snapshot.
Click a linked name to open the sheet. The activity log records connection changes and the results of
commands issued through Scrying Glass. Select **Issues only** to review interruptions, stale data and
command problems. The GM sees the last 100 events in memory. Disconnecting, switching adventures
or quitting clears the log.

The room counts linked heroes with current data and shows how many allow HP changes.

Expand **LSS sheet diagnostics** on a linked card to see when the last current snapshot arrived and
the most recent command result for this character in the activity log. With commands enabled, open,
show, hide, reload or close the embedded sheet. Reload and close are disabled while a command is pending.
Reloading the sheet never repeats a command.

Open “Sheet diagnostics” to manage windows and check memory usage. The **Background sheets** menu saves your choice without disconnecting the room.

- **Whole party** opens linked sheets with commands enabled, loading two at a time.
- **Smart** opens a sheet when you visit the character card, open its combat panel or send a command.
  You can request damage or healing directly in the tracker. Scrying Glass waits up to 20 seconds for permission.
  Other controls appear when LSS grants access. A lost connection cancels a waiting command.
  Automatically opened hidden sheets close after five idle minutes. Visible and manually opened windows
  stay open. Pending commands suspend the timer.
- **Manual** lets you choose which sheets to open.

Commands require
sign-in and edit access. “HP editing available” means LSS allows damage or healing.

- Pause stops sync for a card and releases the window if no other link uses it. Resume queues the sheet
  when automatic opening is enabled.
- Close sheet closes only the embedded window until you reopen it or reconnect. You can show a sheet
  and hide it again. With automatic opening off, choose “Open LSS in Scrying Glass” for each sheet you need.
- After a load failure Scrying Glass retries after 2, 6 and 18 seconds. If all three retries fail, check access
  and choose Reload sheet. Scrying Glass never replays game commands when restoring windows.
- Check memory reports approximate combined resident memory of the sheet processes at that moment.
  Changing adventures or disconnecting the room closes its windows.

In the character’s row, click − for damage or + for healing. Each click applies one point
unless you enter an amount first. You can also type `-7` or `+7` and press Enter. Escape clears the field.
Leaving the field does not apply the change. After each confirmed action, LSS sends the updated HP
back to the tracker. Turn order stays local.

Click the HP value with the arrow to open the character’s combat panel. It lists available LSS commands
for damage, healing, temporary HP (0 clears them), conditions, exhaustion and resources.
In read-only mode, click **LSS** below local HP to inspect room values without sending changes.
Under Conditions, click the list icon with a plus sign to add an effect. A linked hero uses LSS, while an unlinked or paused
hero uses Scrying Glass. Local conditions return when you pause the link or disconnect. A temporary connection
loss disables editing. Use − and + to change LSS exhaustion. A lock marks a condition held by another effect.

Connections are local to the adventure path and require a system keyring. Moving or renaming the folder may
require reconnecting. Disconnect removes the local session. Revoke access in the room settings on the LSS website.
The account used for imports and the Grimoire is separate.

Signed in to your LSS account (Settings → Integrations), you don't need the file at all: “Import a copy…” in the Long Story Short panel on the Characters tab or “From Long Story Short…” in the "+" menu of the Cards tab lists your characters — tick them and import them into the current adventure's party
folder. A player's character comes by a link to its sheet pasted in the same window: the player opens access to it by
link or gives it to your account in LSS (by your LSS ID) and sends you the link. Characters of a system come only
into adventures of that system: an LSS character won't go into a Pathfinder or "The Nineties" adventure.

The player remade their character (say, after the GM's notes)? The card has "Update from LSS…": signed in to LSS, the
app takes the sheet from the account itself, otherwise pick the new export (a file or the clipboard); then it shows what changed — level, abilities, hit points, AC, skills, attacks, spells, lines of equipment and
features (+ added, − gone). As in a git merge, every change and every line has a "take new" checkbox: unchecked keeps
the old value in the card (for example, take the new weapon but keep the removed rope). "Update the card" applies the
selection; portraits, notes, tags and side stay, and the previous version goes to the app's trash. Importing the same
character again (by its LSS sheet or by name in the same folder) doesn't make a copy either but shows the changes and
asks: update the card, create a new one or skip. A sheet can also be started and kept right in the app: pick the
"Player character" kind in the card editor.

**LSS spell cards.** If the spellbook in LSS is kept as cards, the character export has only spell numbers, without
names. The app takes the names from the "Long Story Short spells" table (Settings → Integrations → Long Story Short).

The easy way is to sign in to your LSS account there ("Sign in…"): the LSS page opens in a window of the app, you sign
in as usual, and the window closes itself. After that the app asks LSS for the numbers the table lacks on every import
and update of a character — both spells of the general database and the ones players made themselves (as long as your
account can see the character). "Load the whole Grimoire" fills the table with the spells of both editions at once. The
app never sees your password: it keeps only the session of that window, and asks LSS only when you import or press a
button. "Sign out" forgets the session.

Without an account the app uses only what the table already has: whatever is missing is listed in a warning on import
("not found: 3 of 8"), and you can switch the spellbook in LSS to text. The table is stored in the library
(`lss-spells.json`) and goes into backups.

A stat block or sheet opens in a side drawer on the right — from Characters, Files and the initiative tracker, without
leaving the current tab (Esc or pressing again — close, "In a tab" — open in the Cards tab).

**Rolls** — right from the stat block and the sheet: the "Attack" button under an action rolls a d20 and the damage at
once (on a natural 20 the damage dice are doubled), damage buttons roll only damage. Numbers are clickable too:
modifiers, saving throws, skills, initiative, attacks on a character sheet. Shift — with advantage, ⌥ — with
disadvantage. Results go to the Rolls log in the GM's window; the players don't see them.

Tiles in the Characters (portraits and monsters), Backgrounds and Handouts tabs, as well as pictures and cards in
Files, can be dragged within their group (folder) — for example, to put together everything for one scene. The order
is shared: what is rearranged in Files stays so in the tabs. It is remembered in the vault, new pictures go to the end,
files on disk aren't touched. Dragging is off while searching.

**Your own cards** are made in a visual editor ("+" in the Cards tab) — with a live stat block preview, several
portraits and GM notes. A built-in card can be edited in place: the edit is saved to the library and replaces the
built-in one everywhere — in the list, combats, on maps, in search (the list marks it "edited"); "Restore as in SRD"
removes the edit (the file goes to trash). A separate card based on a built-in one — "Make a copy…". Spellcasting is a
section of its own in the editor: the spellcasting ability, save DC and attack bonus (empty — worked out from the
ability and proficiency bonus) and spell groups: cantrips, "at will", "N per day", levels with slots. Names are
suggested from the compendium; in the stat block they are links to the entries, with a spell attack roll button next
to them. Spellcasting already written as a trait's text (as in the SRD) moves into this section with "Move from …".
Your cards are ordinary JSON files in the adventures' bestiary folders (monsters / bestiary / …) or in the library
shared by all campaigns — in the app's data folder (it can be changed in settings, for example to put it in the cloud).
The app asks where to keep a new card or a copy; "Move…" moves a card between adventures and the library without a
copy. In these folders the app creates and saves card files itself and copies pictures from disk next to the card.
Cards of version 0.9 from the hidden `.scrying-glass/cards` folder are moved into `monsters` in the vault root on the
first open. The card format isn't tied to D&D: it records the system and the language. Card files can be edited in
another app (or synced through the cloud): the app rereads them at once. If a file changes while the card is open in
the editor, the editor offers to load the new version or keep your edits. A card can have several languages:
"+ language" on the card page opens a translation in the editor. Card portraits are shown to the players with a
click, including those from the library.

Cards can be shared: export (a button on the card page — with all languages, or the "+" menu — the whole campaign or
the library) saves one JSON file together with the portraits. Import from the "+" menu adds the cards as new ones to
the campaign or the library.

The built-in bestiary: System Reference Document 5.1 and 5.2.1 © Wizards of the Coast, CC BY 4.0; numbers —
5e-bits/5e-database; the Russian translation — OmnisGM (rules.omnisgm.com), CC BY 4.0. More in
`content/dnd5e-srd/README.md`.

## Music

Any folder with audio files (mp3, ogg, m4a, wav, flac) is a playlist. Tracks change with a crossfade; there are
shuffle and repeat. Ambience can be layered over the music: looped sounds (rain, tavern, battle) with their own volume.
The sound comes from the GM's computer and keeps playing even if the player screen is closed. Nothing plays by itself
after launch. The output device (for example, speakers instead of headphones) is chosen in the Music settings and
remembered on this computer.

**Fight music.** Mark a playlist "For fights" (the button above its tracks, or "Play in fights" in its menu) — one for
each adventure. When a fight begins in the initiative tracker (round 1), the music turns to it by itself; when the fight
is over, what played before comes back, from where it stopped (paused, if it was paused). Music you put on yourself
during the fight stays. "Back" in the Music block of the right panel brings the earlier music back before the fight ends.

Hotkeys (⌘ on macOS, Ctrl on Windows and Linux): ⌘P — pause, ⌘→ / ⌘← — next / previous track, ⌘↑ / ⌘↓ — volume,
⌘⇧A — ambience, ⌘B — black out the player screen, ⌘1…⌘9 — scenes, ⌘K — search. Every shortcut of the app is listed
in ⌘, → Hotkeys (with a search); the common ones — settings, search, black out, music — can be changed there: click the
keys and press the new combo. A combo needs ⌘/Ctrl or Alt (F1–F12 may go alone); the system's own (copy, paste, undo,
quit…) and taken ones are refused. The scenes move as a row: press, say, ⌥1 — and they are ⌥1…⌥9. Hints on buttons show the current keys: "Search · ⌘K".

## Backups and moving data

**Backups** (settings → Backups): the app takes snapshots of everything created in it — scenes, fog, pins and tokens of
maps, prepared encounters, notes, cards, the library (without pictures) and settings. A snapshot is taken when
the vault opens, every half hour of work (if something changed) and on quit; the last 20 are kept plus one per day for
a month, manual ones — always. The snapshot folder can be chosen (for example, in the cloud) — existing snapshots move
there, and a full copy is offered there by default too. "Restore…" brings back the vault data and/or the library; a
snapshot of the current state is saved first. Snapshots live in the app's data folder (`backups`). Snapshots don't copy
pictures and music — those are your files, keep them safe with Time Machine or the cloud. "Full copy to a file" is
there too: one `.sgbackup` file — settings, the whole library and the vault data (optionally with pictures and music).
"Restore from a file…" — into this vault or another folder (for example, on a new computer): files from the copy
replace the same ones, the rest stay, the folder structure (and empty folders) comes back.

**An adventure as one file** (the adventure switcher menu above the side panel): "Export “…”…" saves a `.sgpack` file —
the adventure folder with all pictures, notes and cards (music — if you like), its scenes, maps with fog, pins
and tokens, prepared encounters, tile order and the shared cards the encounters and pins refer to. "Import adventure…"
adds it to the open vault: if the name is taken, the app asks for another; paths are recalculated; shared cards go to
the library (yours aren't overwritten). A snapshot is taken before the import. A `.sgpack` is a plain ZIP. There too:
"Export party…" (the adventure's player character sheets with portraits — one cards file) and "Import characters…"
(such a file or a Long Story Short export — straight into the current adventure's party folder). "Delete “…”…" is there
as well: the adventure folder goes to trash, its scenes, encounters and map markup are removed from the app; from the
trash the adventure comes back together with them. A snapshot is taken before deleting.

**Adventure repository** ("Find adventures…" and "Publish “…” to the repository…" in the adventure menu, or Settings →
Community → Browse): share an adventure with other GMs and download theirs. The catalog shows every source
turned on: the app's own repository and any other you add by address (say, your group's or club's). A published adventure is a `.sgpack` (music and PDFs — if you choose; pictures go lighter: an opaque PNG as a JPEG, sides up to 4096 px — your files stay as they are)
with a title, description, language and cover; a new version replaces the old one, you can take it
down any time. Something wrong with someone's adventure? "Complain…" sends it to the repository's admin (who
sees complaints in the catalog after entering the admin token in Settings → Community). Downloaded adventures are offered their new versions (the old copy goes to the trash). Whatever you publish remembers what it needs from the same repository — the system (its pack or the system's data) and the supplements an adventure uses, of at least the version you had; the catalog lists them under "Needs", and "Download" brings the missing ones first and links the supplements to the adventure; an adventure exported to a file carries the same list, and importing it offers to download what is missing. Your
adventures are tied to your author key, made on the first publish. Settings → Community shows its 24 **recovery
words** — write them down on paper, and "Restore by words…" brings the same key back on another computer or after a
reinstall (the key can also be saved to a file and loaded). Until the key is kept somewhere, a plate after a publish
reminds you ("Show recovery words…", "Save the key to a file…", "It's saved already", "Later" — for three days). The repository service lives in `server/` (Helm chart included).


Publishing excludes party folder contents, player character cards and their portraits.
It removes party tokens and combatants, along with player references in scenes, map pins and prepared encounters.
Review notes, covers and handouts manually. Exporting a local `.sgpack` file keeps player characters.

## Role-playing systems

The adventure switcher also sets the adventure's **system** (D&D 5e 2024 or 2014, Fate Core, Mausritter, Forged in the Dark; for "Whole vault" — the
default system). Cards, combat suggestions, ⌘K search and the compendium show what fits that system (both D&D editions
together); the built-in SRD and the D&D tools (encounter difficulty, point buy) — only in D&D adventures. A compendium
entry is tied to a system with the `system:` field in the header (`fate-core`, `dnd5e` …); without it spells, items,
feats and conditions count as D&D entries, while rules and notes fit any system. Systems you don't need are turned off
in settings (Game systems): their content disappears everywhere — cards, SRD entries, adventures
with that system (together with their scenes and encounters). The files stay in place: turn the system back on and
everything returns. Adventures created before systems existed count as D&D 5e (2024).

**Fate Core** is a system pack: install it from Community → Systems (Settings → Game systems → Find systems), it
can be deleted and installed again. The card (one for player characters and NPCs): NPC importance, high concept,
trouble and other aspects, the eighteen skills (only those above 0 are shown; a click rolls 4dF + skill into the log,
the total named by the ladder: "Good"), stunts, refresh, physical and mental stress (boxes by Physique and Will),
mild, moderate and severe consequences. The tracker in a Fate adventure: turn order by Notice without a roll, both
stress tracks with a click, the consequences as text, "take out", aspects on participants instead of conditions; a portrait turns red for the players with the checked stress and consequences. The "Aspects &
fate points" block in the right panel (Fate only): scene aspects with free invokes (the players don't see hidden ones
until they are revealed) and fate points — for the party's characters ("Party" button, refresh from the card; "New
session" — up to refresh) and for the GM ("new scene" — one point per character). The players see aspects and points
(by the portraits) in the chosen corners of the screen — by default bottom left and right; the corner is picked with
the diagram by the title, next to it — the eye: show or not.

A D&D player character can be sent to Telegram as a picture of a paper character sheet (the paper-plane button on the card): abilities, saves and skills, AC, HP, attacks, spells, features and equipment, labelled in the card's language. A character of a system pack (yours included) goes the same way: its sheet on parchment in two columns, with the portrait and what is spent at the table.

**Mausritter** is a system pack too (Community → Systems). One card for creatures and mice: HP (Hit Protection), STR,
DEX, WIL, armour, attacks (a click on the row rolls its damage die), critical damage, abilities, wants, warband scale.
A mouse also gets a sheet: level, XP, pips, background, birthsign, coat, physical detail, Grit and ten inventory slots
(two paws, two body, six pack) with usage dots; a condition takes a slot. A click on STR, DEX or WIL rolls a save:
d20 at or under the attribute (Shift — advantage, the lower of 2d20; ⌥ — disadvantage). The tracker in a Mausritter
adventure: HP, STR / DEX / WIL now and maximum; damage past HP goes to STR, STR 0 takes the combatant out; no
initiative roll (mice act before or after the opponents by a DEX save — the list's order); the Mausritter
Conditions. **Tools → Generators → New mouse** (Mausritter adventures) makes a
new mouse by the SRD procedure: attributes (3d6, the two highest — the dice are shown; to swap two, as the SRD allows, edit the card),
HP and pips, the background with its two items (a weak mouse gets items of another background), torches, rations, a
weapon, birthsign, coat, physical detail and a name; "Create card" opens a mouse sheet with the inventory laid out
(weapon in the paws, armour on the body, the rest in the pack), "To journal" and "Copy" — as text. **Tools →
Mausritter tables** (Tools → Generators, they come with the package as data) rolls on the GM tables of the SRD by its rules: a mouse settlement (size — the lower of 2d6,
governance — d6 + size, cities and towns get two features or trades, a name and, from a hamlet up, a tavern), a hex
(the landmark by hex type, its detail by d6 and d8), an adventure site (theme and N rooms: type, creature, treasure
and what is there), a treasure horde (a d20 more for each "yes"; magic swords with a 1-in-6 curse, spells, pips
counted), a GM mouse, hirelings (a WIL save or 20p, then how many look for work, each with d6 HP and 2d6 attributes
and a card in one click), an adventure seed, the weather and event of a season (poor weather is marked) and a
reaction. The dice are shown; "To journal" and "Copy" take the result as Markdown. **Tools → Factions** keeps the
adventure's factions: resources, goals with progress marks (a click marks one), and "Between sessions" rolls d6 + the
faction's relevant resources − a rival's for each current goal (4–5 — a mark, 6+ — two; a completed goal suggests a
new resource); the ten example factions of the SRD are added from a list. Under the factions — the party's
**warbands**: "Form a warband" makes its card by the SRD (d6 HP, STR/DEX/WIL 10, d6 clubs and axes, warband scale, the
casualty rules in its text) in the adventure's bestiary folder, one click adds it to the fight; the upkeep (1000p a
week) is counted by the days of the exploration clock, and an owed week shows in the Exploration block too. The **Exploration** block in the right panel
counts turns in an adventure site (every third — an encounter roll: 1 — an encounter, 2 — an omen; every sixth —
torches mark usage) and watches of travel (four a day; morning and evening start with an encounter roll and its hour).
Factions and the clock belong to the adventure: they go into the .sgpack and to the trash with it. **Tools → Generators →
Constructions** prices a burrow by the SRD: rooms (poor, standard, grand) and tunnels in 6" cubes give the materials,
the upkeep (1% a month), the days of digging for so many tunnel diggers (three dig a cube of soil a day, other
materials take twice as long) and their wages; "To journal" writes the plan as a table. **Tools → Generators → Shop** is the SRD
price list by its sections with a search: human-made tools only "Near humans", "For a warband" — equipment ×20; a
click puts an item into the basket with the total.

**Forged in the Dark** (the Blades in the Dark SRD; not the Blades setting) is a system pack too (Community → Systems;
its cards from before 0.64 are read as they are). One card for the scoundrels and for NPCs:
playbook, heritage, background, vice; twelve actions rated 0–4 under Insight, Prowess and Resolve; stress 0–9, traumas,
harm (two lesser, two moderate, one severe), armor, special abilities, items, coin, stash and XP; an NPC's tier. A
click on an action — an action roll of its dots (6 — full success, 4–5 — partial, 1–3 — bad outcome, two sixes —
critical; no dots — 2d6, the lowest), on an attribute — a resistance roll (stress = 6 − the highest die, a critical
clears one). The tracker has no initiative: the list's order, a stress line of nine boxes and five harm lines, free
conditions. Progress clocks (the right panel) are part of this system. **The crew** of the adventure — Tools → "Crew": name,
type, reputation, lair, hunting grounds, contact; tier and hold, rep with turf (a full tracker strengthens hold or buys
the next tier for tier × 8 coin), heat (at 9 — a wanted level, the excess rolls over) and wanted level, coin against
the vault, crew xp, special abilities, upgrades, claims, cohorts (gangs and experts with quality, edges, flaws and
harm) and factions (tier, hold, status −3…+3; war is flagged). "After the score" counts rep by the target's tier, heat
by exposure and circumstances, coin from the loot; "Entanglement" rolls wanted-level dice in the heat column and links
the result to the rules. The right panel keeps heat, wanted level, rep, coin and the entanglement roll at hand. The
crew goes into the .sgpack and to the trash with the adventure. This work is based on Blades in the Dark (found at http://www.bladesinthedark.com/), product of One Seven Design, developed and authored by John Harper, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).

**Systems described by a file** (system packs, a first version): a system can be a JSON file instead of code — the
sections and fields of its cards (numbers, texts, choices, dots, tracks of boxes, tags, lists, formulas), the rolls on
them (d20 + bonus, d100 under a value with hard and extreme successes, 2d6 with bands of outcome, a pool of dice with
successes or the best die and a push, 4dF, sums, exploding dice) and what the initiative tracker shows. The app draws
the card, its editor, the rolls and the tracker from it. Sample packs are in the Community (Find adventures → Systems,
or Settings → Game systems → Find systems): **Pool of Sixes** (in the style of Year Zero: attributes and skills roll
a pool of d6, sixes count, a roll can be pushed) and **Percentile Horror** (d100 under characteristics and skills);
their files are in `samples/systems/`. On the very first launch the app asks what you play: the two editions
of D&D (in the app) and the systems of the official repository (Fate Core, Mausritter, Forged in the Dark, the samples)
with checkboxes — the ticked ones are downloaded, the unticked editions of D&D are turned off. Later Settings → Game
systems turns systems on and off and deletes pack systems; more are in the Community. Fields marked at the table (hit points, sanity, stress) are one value on a phone and in the tracker, and a new fight does not heal them. A system can also have its own random tables and generators: the builder's Generators tab, a table is a text with one row a line, a trial roll is right there, a line can have a condition (“only if Size is at least 3”), and the result can become a card, filled by the titles of the sheet's fields; they are published with the system; price lists and calculators are made there too, and the Compendium tab has the system's own kinds of entries with their fields. A system also lists what of the app it uses (the builder's Features tab: time in the game, progress clocks, aspects and tokens, a crew sheet, an exploration clock, factions): when the app learns something new, it appears there marked as new, and the author turns it on and publishes a new version without remaking the system. A section can read like a stat block: lines of text with rolls, attacks with their penalties, damage with ×2, [[links]] and {dice} in long text. A section can be a table of fields, a number can count by a formula until a value is typed, and a type of compendium entries can have its own filter and groups. The name, NPC, tavern, settlement and hook generators can be turned on for any system. A system can also set a defence column for the tracker, a threat budget above a fight and the line under a compendium entry. A roll's outcome can change a field marked at the table by itself (“Hunger +1”), and the roll log can take it back. A pool can have special dice that replace part of it, extra successes for pairs of top faces and a limited push, and it can take a second trait picked at the roll («Strength + Brawl»). A track can hold two kinds of marks in the same boxes — light and heavy damage: light ones past a full track turn heavy. A pool can count dice by kind, as in Year Zero: attribute, skill, gear, stress and artifact dice (d8–d12), a 1
on an attribute or gear die is a bane that stays on a push, a stress 1 is panic, a push can add a stress die, and dice
can be added or taken at the moment of the roll; a d20 roll can be judged by degrees of success against a DC typed in
the roll log; a pool can cap its dice, ask for the successes needed and be changed after the roll (a success added,
a die rolled again by a click, the failed dice or the 1s again, fives as successes); conditions can carry a number («Frightened 2»). Your own systems are made in **Tools → System builder** (also from Settings → Game
systems), step by step: About the system · Sheet · Tracker · Compendium · Try it. A new system starts blank or from a
template of a kind of game (a pool of d6, d20 + bonus, 2d6 + stat, the best of a pool, a die under the value, 4dF); the
sheet is shown as tiles on sample values, a click on a field opens it beside: its kind, what a click rolls — a recipe
in words with its numbers as a sentence («Roll Body + Strength d6, a success on 6 and up, no more than 15 dice») and a
trial roll; formulas are read back with the names of the fields. A built-in system can be copied and changed. They are saved to `systems/` in the library (every vault sees
them) and can be exported to a file and imported. A system can have its own **compendium** (rules, conditions, gear —
Markdown entries shown in its adventures like built-in ones; a condition in the tracker opens its entry) and can be
**published in the Community** («Publish…» in the builder): Find adventures → Systems lists them, «Install the system»
puts one in your library, new versions are announced on launch. An adventure made on a system you don't have says so
and offers to install it.

**Bestiaries in the Community**: your own cards (monsters, NPCs, with their pictures) can be shared as a bestiary —
Cards → «+» → «Publish a bestiary…» (or Community → Bestiaries): tick the cards, give it a title, a description and a
cover. «Add to the library» puts another GM's bestiary into your library (Cards, every campaign); a new version
replaces its cards, «Remove from the library» sends them to the library's trash.

## Parts of the app

Settings → Parts of the app hides what you don't use: tabs, blocks of the right panel, Telegram and single tools. Nothing
is deleted, and what other parts do with a hidden one still works; turn it back on and everything is in its place. The
first launch offers the same list after the choice of systems.

## Files and trash

Pictures, maps and tracks can be deleted from the app («⋯» or a right click → Move to trash).

**Trash** — the app's own, like Obsidian's: deleted files, cards, compendium entries and adventures move to the
hidden `.trash` folder of the vault (or the library — for shared ones) rather than the system trash, which may be
emptied on its own. Files → Trash at the bottom of the tree: what, from where and when was deleted, "Restore" to the old
place (missing folders are created; a taken name — "x (2)"), "Delete forever" and "Empty trash". In settings (Files →
Trash) you can turn on automatic cleanup — after a week, 30 or 90 days, a year — or delete right away, without the
trash.

In card folders (monsters, characters, party) Files shows the cards themselves: they can be opened, moved and deleted
(with their pictures — optionally), and "New card" and "Import cards…" create and import cards right into the open
folder. A picture from the clipboard (a screenshot, "Copy image" in a browser, a file copied in Finder) can be pasted
into the open folder in Files with "Paste" or ⌘V. The Characters, Backgrounds, Handouts, Maps and Music tabs have the
same button and ⌘V: files copied in Finder or Explorer (all of them; music in Music) or a picture go into that tab's
folder in the current adventure (without an adventure — into the vault root). No need to know the folders at all:
drag files from Finder or Explorer onto one of these tabs or onto its icon in the ribbon — they are copied into the
right folder (what's going to happen is shown while dragging; files of the wrong kind are skipped, with a note).
The app watches the folder: new and deleted files show up at once. The user's files aren't changed; the app keeps its
own data (captions, what's on screen) in `.scrying-glass/state.json` inside the vault. Paths there are relative, so the
vault can be synced between computers.

The app offers to move version 0.3 data (linked folders and pictures added by hand) on the first open of a vault.

## Project structure

TypeScript + Svelte 5 + Electron, built with electron-vite. An Obsidian-like interface: a module strip on the left, a
side panel, tabs, the player screen preview on the right. Settings: ⌘, (Ctrl+,).

- src/main/: the core (state, vault, saving, windows, migration of older versions' data)
- src/preload/: the bridge between the windows and the core (window.api)
- src/shared/: shared types; state and actions are derived from the module list; vault.ts — the vault tree;
  i18n/ — the localization core and dictionaries
- src/renderer/control/: the control window (shell, tabs, settings, player screen panel)
- src/renderer/display/: the player screen window
- src/renderer/lib/: shared by the windows: state, theme, the player screen stage (Stage.svelte)
- src/modules/<name>/: app features
  - main.ts: core state and actions (defineModule)
  - control.ts: what the module adds to the control window (defineControl): icon, tab, side panel, a block in the
    player screen panel, a settings section, actions on pictures and tracks, an invisible background component (that's
    how the music player works)
  - display.ts: a layer on the player screen (defineDisplay)
  - i18n.ts: the module's messages (English and Russian)
  - ui/: the module's Svelte components
- src/systems/<system>/: role-playing systems in code, as plugins (D&D 5e): stats, stat block, editor, tracker, its tools,
  compendium types, importers (Long Story Short), its messages; the core asks them what they add (systems/plugin.ts,
  systems/ui.ts) and knows no system by name; a new one is a folder and a line in systems/plugins.ts and systems/ui.ts.
  src/systems/pack/ — systems described by a file (Fate Core, Mausritter, Forged in the Dark: content/<id>/system/)
- content/<id>/: packages (.sgcontent) of the games: a system, its creatures and compendium books, downloaded from the Community (`npm run build-content`)
- content/<id>/: downloadable content of systems (D&D's SRD: content/dnd5e-srd/, built by scripts/import-srd.ts and
  import-compendium.ts), packed by scripts/build-content.ts and published to the Community
- src/modules/index.ts: the list of core modules, a new module is added here; the windows pick up control.ts and
  display.ts by themselves

For testing, the app can run with a separate data folder: `SG_USER_DATA=/path npm run dev`.

## License

GNU GPL version 3 or later (`LICENSE`). The built-in bestiary and compendium are SRD 5.1 / 5.2 material under CC BY 4.0,
credits in `content/dnd5e-srd/README.md`; the Fate compendium is based on the Fate
Core SRD (Evil Hat Productions, CC BY 3.0); the Mausritter creatures and compendium — Mausritter SRD 2.3.1 (Losing
Games and Isaac Williams, CC BY 4.0); Forged in the Dark — the Blades in the Dark SRD (One Seven Design, John Harper, CC BY 3.0). PDFs are shown with pdf.js (Mozilla, Apache 2.0). Note fonts (Marck Script, Bad Script, Caveat, Great Vibes, Amatic SC,
Neucha, Comforter Brush, Cormorant Garamond, Old Standard TT, Kurale, Forum, Yeseva One, Ruslan Display, Ponomar,
Monomakh, Underdog, Rubik Wet Paint, Rubik Distressed, Rubik Beastly, Rubik Marker Hatch, Rubik Burned, Shantell Sans — a fixed
instance of its bouncy hand) — SIL Open Font License 1.1, the license texts
lie next to the fonts in `src/renderer/lib/note/fonts/`. The IBM VGA font of one hidden theme (PxPlus IBM VGA 8x16)
— The Ultimate Oldschool PC Font Pack by VileR (https://int10h.org/oldschool-pc-fonts/), CC BY-SA 4.0, the license
text in `src/renderer/lib/fonts/oldschool/`. Seal emblems — Lucide outlines (ISC). Built-in sounds
(`resources/sounds/`): ambience — Nature Ambient Pack Vol 1 and Pirate Pack Vol 1, JC Sounds, CC BY 4.0; effects — Kenney (RPG Audio),
artisticdude (RPG Sound Pack), rubberduck (100 CC0 SFX #2), CC0; more ambience and effects — Joseph Sardin,
BigSoundBank.com, CC0. More in `resources/sounds/README.md`.
