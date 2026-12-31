import type { LoggedCommand } from '../../shared/lssRoom';
import { t } from '../../renderer/lib/i18n.svelte';

export function roomCommandLabel(c: LoggedCommand) {
  if (typeof c === 'number') return t(c < 0 ? 'dnd.sync.damage' : 'dnd.sync.heal') + ' · ' + Math.abs(c);
  switch (c.type) {
    case 'hp.current.reset': return t('dnd.sync.reset');
    case 'hp.temp.set': return t('dnd.room.temp') + ' → ' + c.amount;
    case 'condition.add':
    case 'condition.remove': return (c.type === 'condition.add' ? '+ ' : '− ') + t(`dnd.cond.${c.condition}`);
    case 'exhaustion.adjust': return t('dnd.cond.exhaustion') + (c.delta > 0 ? ' +1' : ' −1');
    case 'spell.charge.spend': return t('dnd.room.charges') + ' · ' + c.spell + ' −1';
    case 'resource.current.adjust': return c.resource + (c.delta > 0 ? ' +1' : ' −1');
    case 'resource.current.reset': return c.resource + ' · ' + t('dnd.room.reset');
  }
}
