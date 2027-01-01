// Pathfinder 2e messages: only the importer's. The sheet, the tracker and the compendium types speak from the pack
// (content/pf2e-core/system/pf2e.json).
import type { Messages } from '../../shared/i18n/core';

export const en = {
  'pathbuilder.fileTitle': "Pathbuilder 2e character export",
  'pathbuilder.filter': "Pathbuilder character",
  'pathbuilder.notExport': "This is not a Pathbuilder 2e character export",
  'pathbuilder.unnamed': "Unnamed",
};

export const ru: Messages<typeof en> = {
  'pathbuilder.fileTitle': "Экспорт персонажа из Pathbuilder 2e",
  'pathbuilder.filter': "Персонаж Pathbuilder",
  'pathbuilder.notExport': "Это не экспорт персонажа из Pathbuilder 2e",
  'pathbuilder.unnamed': "Без имени",
};
