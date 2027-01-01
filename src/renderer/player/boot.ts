import { activate as rules } from '../../systems/generated/load-rules';
import { activate as phones } from '../../systems/generated/load-phones';

if (import.meta.env.PROD) {
  const enabled: string[] = await (await fetch('/active-systems')).json();
  await rules(enabled);
  await phones(enabled);
}
await import('./main');
