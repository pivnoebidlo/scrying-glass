import { elapsed, type Playback } from '../../shared/video';

// Map previews that are not on the player screen loop independently.
export function playback(node: HTMLMediaElement, initial?: Playback) {
  let clock = initial;
  let disposed = false;
  function sync() {
    if (disposed || !node.readyState || node.error) return;
    if (clock?.started === null && !node.paused) node.pause();
    if (clock && Number.isFinite(node.duration) && node.duration > 0) {
      const target = elapsed(clock) % node.duration;
      const tolerance = clock.started === null ? 0.015 : 0.25;
      if (!node.seeking && Math.abs(node.currentTime - target) > tolerance) node.currentTime = target;
    }
    if (clock?.started !== null && node.paused) void node.play().catch(() => {});
  }
  node.addEventListener('loadedmetadata', sync);
  document.addEventListener('visibilitychange', sync);
  const timer = setInterval(sync, 4000);
  sync();
  return {
    update(next?: Playback) {
      clock = next;
      sync();
    },
    destroy() {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      node.removeEventListener('loadedmetadata', sync);
      node.pause();
      node.removeAttribute('src');
      node.load();
    },
  };
}
