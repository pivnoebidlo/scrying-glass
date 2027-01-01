// Metadata formerly supplied by the built-in plugin. Older installed packs and
// their editable copies must still work before the GM updates the library.
const previous = {
  importers: ["pathbuilder"],
  suggestedContent: ["pf2e-core"],
  sheetEntries: ["pf2e-spell", "pf2e-feat", "pf2e-action", "pf2e-ability"],
  combatEntry: {"type": "pf2e-hazard", "when": "complexity", "values": ["complex", "сложная"], "initiative": "stealth", "skill": {"en": "Stealth", "ru": "Скрытность"}, "hp": "hp", "defence": "ac", "rank": "level"},
  inventoryTypes: ["pf2e-item"],
  stockSection: "consumables",
  advancementFields: ["level", "perception", "skills", "str", "dex", "con", "int", "wis", "cha", "ac", "fort", "ref", "will", "hp", "speed", "class_dc", "strikes", "spell_text", "feat_text", "focus_max", "slot1_max", "slot2_max", "slot3_max", "slot4_max", "slot5_max", "slot6_max", "slot7_max", "slot8_max", "slot9_max", "slot10_max"],
};

export function upgradePack(raw: Record<string, unknown>): Record<string, unknown> {
  if (raw['id'] !== 'pf2e' || (typeof raw['format'] === 'number' && raw['format'] >= 17)) return raw;
  const uses = Array.isArray(raw['uses']) ? raw['uses'] : ['worldtime'];
  return { ...previous, ...raw, uses: [...new Set([...uses, 'inventory', 'ships', 'orgs'])] };
}

// Preserve access to custom spells and feats already supported by trusted code.
export function legacySheetEntry(system: string, type: string) {
  return system === 'pf2e' && previous.sheetEntries.includes(type);
}
