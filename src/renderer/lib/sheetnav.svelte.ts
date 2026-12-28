import { getContext, onMount, setContext } from 'svelte';

export interface SheetLink {
  label: string;
  target: string;
  value?: string;
  entry?: string;
  itemId?: string;
  keywords?: string;
  detail?: boolean;
  activate?: () => void;
}

const key = Symbol('sheet navigation');
export function provideNavigation() {
  const nav = $state<{ read?: () => SheetLink[] }>({});
  return setContext(key, nav);
}

// Only the phone provides this context. Build the index lazily while the menu is open.
export function indexSheet(read: () => SheetLink[]) {
  const nav = getContext<ReturnType<typeof provideNavigation> | undefined>(key);
  if (nav) onMount(() => {
    nav.read = read;
    return () => { if (nav.read === read) nav.read = undefined; };
  });
}
