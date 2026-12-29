// Фон экрана игроков: картинка на весь экран. Лежит под портретами.
import { defineModule, type ModuleContext } from '../../shared/module';
import { startVideo, changeVideo, type VideoCommand } from '../../shared/video';
import { visualFiles } from '../../shared/vault';
import type { Fit, SceneState } from './types';

// Если файл фона удалили из хранилища, убираем фон.
function prune(s: SceneState, ctx: ModuleContext): SceneState {
  const tree = ctx.vault.tree;
  if (!tree || !s.background) return s;
  return visualFiles(tree).some((f) => f.path === s.background) ? s : { ...s, background: null, video: undefined };
}

const initialState: SceneState = { background: null, fit: 'contain', dim: true };

export default defineModule({
  id: 'scene',
  persist: true,
  initialState,

  init: prune,
  onTreeChange: prune,

  actions: {
    video(s, command: VideoCommand) {
      return s.video ? { ...s, video: changeVideo(s.video, command) } : s;
    },

    show(s, { path }: { path: string }) {
      return { ...s, background: path, video: startVideo(path) };
    },

    // Фон вместе с размещением (например, при включении сцены).
    set(s, { path, fit }: { path: string | null; fit: Fit }) {
      return { ...s, background: path, fit, video: startVideo(path) };
    },

    clear(s) {
      return { ...s, background: null, video: undefined };
    },

    setFit(s, { fit }: { fit: Fit }) {
      return { ...s, fit };
    },

    setDim(s, { value }: { value: boolean }) {
      return { ...s, dim: value };
    },
  },
});
