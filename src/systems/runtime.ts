// Startup only. The main process checks both halves of a module before
// allowing any window to import its compiled entry points.
import type { SystemPlugin } from './plugin';
import type { SystemUi } from './ui';
import type { PhoneUi } from './sheets';

export const plugins: Record<string, SystemPlugin> = {};
export const phones: Record<string, PhoneUi> = {};
export const views: SystemUi[] = [];
export const messages = { en: {}, ru: {} };
export const activeFamilies = () => Object.keys(plugins);
