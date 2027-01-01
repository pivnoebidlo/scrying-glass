import { getLang } from '../../shared/i18n';
import { newMark, newNote, type Note } from '../../shared/notes';

export const templates = ['mail', 'secret', 'file', 'wire', 'stone', 'lock'] as const;

export function template(id: typeof templates[number]): Note {
  const ru = getLang() === 'ru';
  const base = newNote();
  switch (id) {
    case 'mail': return { ...base, edge: 'torn', font: 'marck', size: 6,
      text: ru ? 'Капитан,\n\nНочью к причалу вернулся «Орион». В журнале семь имён. На палубе я насчитал восемь теней.\n\nНе пускайте их на берег.' :
        'Captain,\n\nThe Orion returned last night. Seven names in the log. Eight shadows on deck.\n\nKeep them off the pier.',
      signature: ru ? 'Лада' : 'Lada', marks: [{ ...newMark('seal', .22, .79), emblem: 'anchor', angle: -8 }],
      interaction: { kind: 'seal', hidden: '', code: '' } };
    case 'secret': return { ...base, paper: 'paper', font: 'caveat', size: 6.3, edge: 'burnt',
      text: ru ? 'Обратный адрес смыло дождём.\n\nБумага пахнет лимоном.' : 'The rain washed away the return address.\n\nThe paper smells of lemons.',
      interaction: { kind: 'heat', hidden: ru ? '---\n## Код шлюза\n# 1707' : '---\n## Airlock code\n# 1707', code: '' } };
    case 'file': return { ...base, paper: 'dossier', font: 'oldstandard', size: 5.3,
      text: ru ? '# ДЕЛО № 07\n## Портовый архив\n\nИмя   Лада Ветрова\nСудно   «Орион»\nЗвание   Капитан\n\nПропала 17 ноября\n\nОсобые приметы на обороте' :
        '# FILE 07\n## Harbour archives\n\nName   Lada Vetrova\nShip   Orion\nRank   Captain\n\nMissing since November 17\n\nIdentifying marks overleaf',
      marks: [{ ...newMark('fingerprint', .75, .81), size: .27, angle: -15 }],
      interaction: { kind: 'flip', code: '', hidden: ru ? '# Особые приметы\n\nНа запястье — якорь.\n\nПри свете фонаря отбрасывает две тени.' :
        '# Identifying marks\n\nAn anchor on the wrist.\n\nCasts two shadows in lantern light.' } };
    case 'wire': return { ...base, shape: 'landscape', paper: 'telegram', font: 'underdog', size: 4.7,
      text: ru ? '# ТЕЛЕГРАММА\n№ 017     ПОРТ     03:15\n\nОРИОН ВЕРНУЛСЯ ТЧК\nВСТРЕЧАЙТЕ У СТАРОГО МАЯКА ТЧК' :
        '# TELEGRAM\nNO 017     PORT     03:15\n\nORION RETURNED STOP\nMEET AT THE OLD LIGHTHOUSE STOP' };
    case 'stone': return { ...base, paper: 'stone', font: 'forum', size: 6.2, align: 'center',
      text: ru ? '# VII\n---\nСемь имён\nвысечены в камне\n\nВосьмое имя\nвысечено в море' :
        '# VII\n---\nSeven names\ncarved in stone\n\nAn eighth name\ncarved in the sea' };
    case 'lock': return { ...base, paper: 'terminal', font: 'underdog', size: 5.3,
      text: ru ? '# ОРИОН\n## ШЛЮЗ 07\n\n> Карантин\n> Герметизация\n\nВВЕДИТЕ КОД' : '# ORION\n## AIRLOCK 07\n\n> Quarantine\n> Sealed\n\nENTER CODE',
      interaction: { kind: 'code', code: '1707', hidden: ru ? '# ДОСТУП ОТКРЫТ\n\n> Экипаж по списку   07\n> Форм жизни   08\n\n## ШЛЮЗ ОТКРЫТ ИЗНУТРИ' :
        '# ACCESS GRANTED\n\n> Crew manifest   07\n> Life forms   08\n\n## OPENED FROM INSIDE' } };
  }
}
