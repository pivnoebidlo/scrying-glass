import * as fs from 'node:fs';
import * as path from 'node:path';
import { newMark, newNote, type Note } from '../shared/notes';
import { roleNames, type FolderRole } from '../shared/vault';
import { SYSTEMLESS } from '../systems';
import type { Scene } from '../modules/scenes/types';
import { trayOf } from '../modules/scenes/tray';
import type { MapData } from '../modules/maps/types';
import type { Weather } from '../modules/maps/weather';
import { anchorStory } from './anchorStory';

const demoRoot = (parent: string, lang: 'ru' | 'en') => path.join(parent, 'Crooked Anchor ' + lang);
export function anchorLanguage(parent: string, root: string | null) {
  return (['ru', 'en'] as const).find(lang => root === demoRoot(parent, lang));
}

// One editable vault per language. Never repair or overwrite a GM's copy on launch.
export function anchorVault(parent: string, assets: string, language: string) {
  const ru = language === 'ru';
  const lang = ru ? 'ru' : 'en';
  const root = demoRoot(parent, lang);
  const stateFile = '.scrying-glass/state.json';
  if (fs.existsSync(path.join(root, stateFile))) return root;
  fs.mkdirSync(parent, { recursive: true });
  const temp = fs.mkdtempSync(path.join(parent, '.anchor-'));
  try {
    const title = ru ? 'Последняя ночь в «Кривом якоре»' : 'Last Night at the Crooked Anchor';
    const file = (role: FolderRole, name: string) => {
      const names = roleNames()[role];
      const folder = (ru && names.find(n => /[а-яё]/i.test(n))) || names[0]!;
      if (folder === '.' || folder === '..' || /[\\/]/.test(folder)) throw new Error('Invalid folder name');
      const dir = title + '/' + folder;
      fs.mkdirSync(path.join(temp, dir), { recursive: true });
      return dir + '/' + name;
    };
    const copy = (role: FolderRole, source: string, name: string) => {
      const relative = file(role, name + path.extname(source));
      fs.copyFileSync(path.join(assets, source), path.join(temp, relative));
      return relative;
    };
    const inn = copy('backgrounds', 'inn.jpg', ru ? 'Кривой якорь' : 'Crooked Anchor');
    fs.copyFileSync(path.join(assets, 'inn.jpg'), path.join(temp, title, 'cover.jpg'));
    const dawn = copy('backgrounds', 'dawn.jpg', ru ? 'Рассвет' : 'Daybreak');
    const lada = copy('characters', 'lada.jpg', ru ? 'Морячка' : 'Sailor');
    const street = copy('maps', 'street.webm', ru ? 'Переулок звонарей' : 'Bell Street');
    const graves = copy('maps', 'graves.jpg', ru ? 'Семь могил' : 'Seven graves');
    const crypt = copy('maps', 'crypt.jpg', ru ? 'Склеп' : 'Crypt');
    const score = copy('music', 'score.mp3', ru ? 'Последний рейс' : 'Last crossing');
    function note(name: string, data: Partial<Note>) {
      const relative = file('handouts', name + '.note.json');
      fs.writeFileSync(path.join(temp, relative), JSON.stringify({ ...newNote(), ...data }));
      return relative;
    }
    const menu = note(ru ? 'Меню' : 'Menu', {
      paper: 'chalk', font: 'neucha', align: 'center',
      text: ru ? '# Кривой якорь\n## Сегодня на ужин\nПохлёбка из мидий — 3 медяка\nПирог с треской — 5 медяков\n\n## Из бочки\nЭль — 2 медяка\nСидр — 3 медяка\n\n---\nСедьмая кружка за счёт дома' :
        '# Crooked Anchor\n## Tonight\nMussel stew — 3 coppers\nCod pie — 5 coppers\n\n## On tap\nAle — 2 coppers\nCider — 3 coppers\n\n---\nSeventh mug on the house',
    });
    const letter = note(ru ? 'Письмо' : 'Letter', {
      interaction: { kind: 'seal', hidden: '', code: '' }, edge: 'torn', marks: [{ ...newMark('seal', .76, .78), emblem: 'anchor', angle: -12 }, newMark('drops', .19, .72)],
      text: ru ? 'Сторожу башни\n\nОни возвращаются на каждый звон. Пока не найдёшь имя капитана, к верёвке не прикасайся!\n\nКнигу я спрятал на кладбище, там, где никто не назван.' :
        'To the tower watch\n\nThey return with every toll. Until you find the captain’s name, do not touch the rope!\n\nI hid the log in the cemetery where no one is named.',
    });
    const log = note(ru ? 'Судовая книга' : 'Ship’s log', {
      paper: 'paper', edge: 'burnt', font: 'caveat', size: 6, signature: ru ? 'Капитан Лада' : 'Captain Lada',
      text: ru ? '# 17 ноября\nШестеро на вёслах и я у руля.\n\nС берега бьют в колокол. Туман такой, что я не вижу рук.\n\nЕсли не вернёмся, позовите меня по имени. Я отвечу своим колоколом.' :
        '# November 17\nSix at the oars and I at the helm.\n\nThe shore bell rings. I cannot see my own hands in the fog.\n\nIf we fail to return, call my name. I will answer with my bell.',
    });
    const maps: Record<string, MapData> = {};
    const stages = [
      { map: street, weather: { kind: 'storm', strength: .52, wind: .32, mist: false }, x: .15, y: .49 },
      { map: graves, weather: { kind: 'mist', strength: .42, wind: .1, mist: false }, x: .5, y: .82 },
      { map: crypt, weather: { kind: 'vortex', strength: .78, wind: 0, mist: true, center: { x: .5, y: .5 }, color: '#46e7d6' }, x: .5, y: .84 },
    ] satisfies { map: string; weather: Weather; x: number; y: number }[];
    for (const { map, weather, x, y } of stages) {
      maps[map] = {
        view: { x: 0, y: 0, w: 1, h: 1 }, grid: { on: false, cells: 18 }, weather, pins: [],
        fog: { base: 'revealed', ops: map === graves ? [{ kind: 'rect', mode: 'hide', x: 0, y: 0, w: 1, h: .38 }] : [] },
        tokens: [{ id: 'sailor', x, y, name: ru ? 'Морячка' : 'Sailor', size: 1.4, portrait: lada, side: 'ally', hidden: false }],
      };
    }
    const sounds = [['Таверна', 'Камин'], ['Буря за стенами', 'Камин'], ['Гроза'], ['Ветер в кронах'], ['Склеп', 'Капель'], ['Порт', 'Рассвет']];
    const story = anchorStory[lang];
    const scenes = story.map(([name, read, gm, tip], i): Scene => {
      const stage = stages[i - 2];
      const scene: Scene = {
        id: 'anchor-' + i, adventure: title, name: (i+1) + ' · ' + name, guide: { read, gm, tip },
        include: { background: true, portraits: true, map: true, handout: true, music: true, ambience: true },
        background: { path: i < 2 ? inn : i === 5 ? dawn : null, fit: 'cover' },
        map: stage ? { path: stage.map, weather: stage.weather } : { path: null },
        portraits: { paths: i === 1 ? [lada] : [] }, handout: { path: null },
        music: { playlist: i === 4 ? score : null, shuffle: false },
        ambience: { loops: sounds[i]!.map(s => ({ path: 'sound:ambience/' + s + '.m4a', volume: .45 })) },
      };
      scene.tray = trayOf(scene);
      scene.tray.handout = [[menu], [letter], [letter], [log], [log], [menu]][i]!;
      return scene;
    });
    const journal = file('journal', ru ? 'Начните здесь.md' : 'Start here.md');
    const intro = ru ? '35 минут · Без системы. Переключайте сцены по порядку. Если план рискованный, предложите игроку цену успеха. Улики доступны при любом исходе.' :
      '35 minutes · No system required. Play scenes in order. Offer a cost for risky successes. Keep clues available regardless of the outcome.';
    fs.writeFileSync(path.join(temp, journal), ['# ' + title, intro, ...story.map(([name, read, gm, tip]) =>
      ['## ' + name, '> ' + read, gm, '**SG** · ' + tip].join('\n\n'))].join('\n\n'));
    const modules = {
      adventures: { list: [title], current: title, initialized: true, systems: { [title]: SYSTEMLESS, '': SYSTEMLESS } },
      scenes: { scenes, active: scenes[0]!.id, throughBlack: false }, scene: { background: inn, fit: 'cover' },
      journal: { pinned: { [title]: [journal] } }, maps: { maps }, music: { volume: .42 },
    };
    fs.mkdirSync(path.join(temp, '.scrying-glass'));
    fs.writeFileSync(path.join(temp, stateFile), JSON.stringify({ modules }));
    fs.renameSync(temp, root);
    return root;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
