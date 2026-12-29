// Backgrounds module messages.
import type { Messages } from '../../shared/i18n/core';

export const en = {
  'video.play': 'Resume video',
  'video.pause': 'Pause video',
  'video.restart': 'Play from the beginning',
  'video.mute': 'Mute video',
  'video.unmute': 'Unmute video',
  'video.volume': 'Video volume',
  'scene.trayHint': "Drag images or videos here or press “+”.",
  'scene.placement': 'Placement',
  'scene.fit': 'Fit',
  'scene.fill': 'Fill',
  'scene.dimTitle': 'Dim the background under portraits',
  'scene.dimDesc': 'When portraits are shown over the background, it darkens so the portraits read better.',
  'scene.howTitle': 'How to show a picture full screen',
  'scene.howDesc':
    'Hover a picture in Files, Backgrounds or Characters and press the “As background” button. Placement (fit or fill the screen) is switched in the Player screen panel.',
  'scene.all': 'All backgrounds',
  'scene.none': 'There are no background folders in the vault yet.',
  'scene.anyOther': 'An image or video from any other folder can be shown as a background from Files.',
};

export const ru: Messages<typeof en> = {
  'video.play': 'Продолжить видео',
  'video.pause': 'Приостановить видео',
  'video.restart': 'Воспроизвести с начала',
  'video.mute': 'Выключить звук видео',
  'video.unmute': 'Включить звук видео',
  'video.volume': 'Громкость видео',
  'scene.trayHint': "Перетащите картинки или видео сюда или «+».",
  'scene.placement': 'Размещение',
  'scene.fit': 'Вписать',
  'scene.fill': 'Заполнить',
  'scene.dimTitle': 'Притенять фон под портретами',
  'scene.dimDesc': 'Когда поверх фона показаны портреты, фон темнеет, чтобы портреты лучше читались.',
  'scene.howTitle': 'Как показать картинку на весь экран',
  'scene.howDesc':
    'Наведите на картинку в «Файлах», «Фонах» или «Персонажах» и нажмите кнопку «Фоном». Размещение (вписать или заполнить экран) переключается в панели «Экран игроков».',
  'scene.all': 'Все фоны',
  'scene.none': 'В хранилище пока нет папок с фонами.',
  'scene.anyOther': 'Картинку или видео из любой другой папки можно показать фоном через «Файлы».',
};
