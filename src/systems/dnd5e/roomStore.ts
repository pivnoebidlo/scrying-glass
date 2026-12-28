import { readable } from 'svelte/store';
import type { RoomView } from '../../shared/lssRoom';

export const room = readable<RoomView | undefined>(undefined, set => {
  let changed = false;
  const unsubscribe = window.api.onLssRoom(value => {
    changed = true;
    set(value);
  });
  void window.api.lssRoom().then(value => { if (!changed) set(value); });
  return () => {
    changed = true;
    unsubscribe();
    set(undefined);
  };
});
