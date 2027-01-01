import { activate as rules } from '../../systems/generated/load-rules';
import { activate as phones } from '../../systems/generated/load-phones';
import { activate as views } from '../../systems/generated/load-views';

if (import.meta.env.PROD) {
  const enabled: string[] = await window.api.activeSystems();
  await rules(enabled);
  await phones(enabled);
  await views(enabled);
}
await import('./main');
