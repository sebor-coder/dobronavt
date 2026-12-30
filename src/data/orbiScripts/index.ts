import type { OrbiMood } from '@/types';

export interface OrbiScriptLine {
  id: string;
  mood: OrbiMood;
  text: string;
}

export const ORBI_SCRIPTS: Record<string, OrbiScriptLine> = {
  // Onboarding & map
  onb_welcome: {
    id: 'onb_welcome',
    mood: 'happy',
    text: 'Привет! Я {droidName}. Как тебя звать, Капитан?',
  },
  map_welcome: {
    id: 'map_welcome',
    mood: 'happy',
    text: 'Погнали, {captainName}! Вся Солнечная система открыта — жми на любую планету!',
  },
  map_idle_hint: {
    id: 'map_idle_hint',
    mood: 'curious',
    text: 'Крути космос и жми на любую планету — даже снизу на полоске!',
  },
  map_return: {
    id: 'map_return',
    mood: 'happy',
    text: 'С возвращением, {captainName}! Выбирай следующий мир.',
  },
  map_hyperjump_ready: {
    id: 'map_hyperjump_ready',
    mood: 'amazed',
    text: 'Ура! Гиперпрыжок заряжен — жми кнопку сверху, {captainName}!',
  },
  map_soft_warning: {
    id: 'map_soft_warning',
    mood: 'thinking',
    text: 'Через пару минут пора на зарядку. Спокойно заканчивай опыт!',
  },
  map_recharge_choose: {
    id: 'map_recharge_choose',
    mood: 'happy',
    text: 'Выбери, о каком открытии расскажешь папе!',
  },
  map_recharge_sleep: {
    id: 'map_recharge_sleep',
    mood: 'sleeping',
    text: 'Всё сохранено. Я на зарядку, а ты — отдохнуть. До встречи!',
  },

  // Quick interactive wonder taps inside ObjectInspect
  inspect_wonder_sun: {
    id: 'inspect_wonder_sun',
    mood: 'amazed',
    text: 'Вспышка на Солнце! Оно греет все планеты вокруг!',
  },
  inspect_wonder_mercury: {
    id: 'inspect_wonder_mercury',
    mood: 'curious',
    text: 'У Меркурия нет воздуха — днём пекло, а ночью мороз!',
  },
  inspect_wonder_venus: {
    id: 'inspect_wonder_venus',
    mood: 'amazed',
    text: 'Облака Венеры раскрылись! Там спрятаны тысячи вулканов!',
  },
  'inspect_wonder_earth-iss': {
    id: 'inspect_wonder_earth-iss',
    mood: 'happy',
    text: 'Смотри, полярное сияние! Воздух Земли защищает нас от космоса!',
  },
  inspect_wonder_moon: {
    id: 'inspect_wonder_moon',
    mood: 'curious',
    text: 'Луна держит приливы морей на Земле! Нажми ещё раз!',
  },
  inspect_wonder_mars: {
    id: 'inspect_wonder_mars',
    mood: 'happy',
    text: 'Пылевой вихрь на Марсе! Вся планета рыжая от ржавчины!',
  },
  inspect_wonder_jupiter: {
    id: 'inspect_wonder_jupiter',
    mood: 'amazed',
    text: 'Гигантская молния! Юпитер больше тысячи наших Земель!',
  },
  inspect_wonder_saturn: {
    id: 'inspect_wonder_saturn',
    mood: 'amazed',
    text: 'Блеск! Кольца Сатурна — это миллионы летающих льдинок!',
  },
  inspect_wonder_uranus: {
    id: 'inspect_wonder_uranus',
    mood: 'curious',
    text: 'Уран катится на боку! Его кольца стоят почти вертикально!',
  },
  inspect_wonder_neptune: {
    id: 'inspect_wonder_neptune',
    mood: 'amazed',
    text: 'Ух, какой синий ветер! На Нептуне он быстрее самолёта!',
  },

  // earth-iss (rocketry) — crystal-clear explanation of ISS & sideways speed
  earth_arrive: {
    id: 'earth_arrive',
    mood: 'curious',
    text: 'МКС — это космический дом вокруг Земли. Построй зелёную дугу и жми «ПУСК!»',
  },
  earth_hint: {
    id: 'earth_hint',
    mood: 'thinking',
    text: 'Выбери ракету «МКС» и крути наклон вбок, пока дуга не станет зелёной!',
  },
  earth_fail_arc: {
    id: 'earth_fail_arc',
    mood: 'thinking',
    text: 'Ракета упала на парашюте — не хватило скорости вбок! Добавь мощности или наклони левее.',
  },
  earth_fail_vertical: {
    id: 'earth_fail_vertical',
    mood: 'curious',
    text: 'Прямо вверх — и обратно вниз! Чтобы не падать, ракете нужно лететь быстро вбок вокруг Земли!',
  },
  earth_fail_heavy: {
    id: 'earth_fail_heavy',
    mood: 'amazed',
    text: 'Слишком тяжело! Выбери ракету «МКС» или добавь мощности огня!',
  },
  earth_wow_escape: {
    id: 'earth_wow_escape',
    mood: 'amazed',
    text: 'Ого, она улетела далеко к другим планетам! Убавь огонь, чтобы остаться рядом с МКС.',
  },
  earth_wow_orbit: {
    id: 'earth_wow_orbit',
    mood: 'happy',
    text: 'Есть орбита! Ракета летит вбок так быстро, что всё время облетает Землю рядом с домом МКС!',
  },

  // moon (physics) — air slows feather + 6x jump explanation
  moon_arrive: {
    id: 'moon_arrive',
    mood: 'curious',
    text: 'Жми «Сброс»! Кто упадёт быстрее: тяжёлый молоток или лёгкое перо?',
  },
  moon_drop_intro: {
    id: 'moon_drop_intro',
    mood: 'curious',
    text: 'Сравни Землю и Луну! Смотри, как воздух мешает перу на Земле.',
  },
  moon_crater_intro: {
    id: 'moon_crater_intro',
    mood: 'curious',
    text: 'Нажми на серую Луну и брось камень — увидишь, откуда взялись ямки-кратеры!',
  },
  moon_hint: {
    id: 'moon_hint',
    mood: 'thinking',
    text: 'Сбрось перо на Земле и на Луне, а потом жми «Прыжок»!',
  },
  moon_feather_earth: {
    id: 'moon_feather_earth',
    mood: 'thinking',
    text: 'Видишь голубой воздух? Он держит перо, как парашют! Теперь переключи на Луну!',
  },
  moon_feather_moon: {
    id: 'moon_feather_moon',
    mood: 'amazed',
    text: 'Упали вместе! На Луне нет воздуха — ничто не тормозит перо!',
  },
  moon_jump_wow: {
    id: 'moon_jump_wow',
    mood: 'amazed',
    text: 'Вот это прыжок! Луна тянет в 6 раз слабее Земли — можно перепрыгнуть целый домик!',
  },
  moon_oblique_round: {
    id: 'moon_oblique_round',
    mood: 'curious',
    text: 'Камень летел наискосок, а ямка всё равно круглая — от сильного удара разлетается пыль во все стороны!',
  },
  moon_crater_done: {
    id: 'moon_crater_done',
    mood: 'happy',
    text: 'Кратер готов! На Луне нет ветра и дождя, поэтому ямки остаются навсегда!',
  },

  // sun (deep_space)
  sun_arrive: {
    id: 'sun_arrive',
    mood: 'curious',
    text: 'Двигай ползунок! Найди зелёную зону, где воде на Земле не жарко и не холодно.',
  },
  sun_zone_intro: {
    id: 'sun_zone_intro',
    mood: 'curious',
    text: 'Двигай Землю к Солнцу и от него — смотри, что станет с водой!',
  },
  sun_scale_intro: {
    id: 'sun_scale_intro',
    mood: 'curious',
    text: 'Голубой шарик — это наша Земля. Жми кнопки и посмотри, какое Солнце огромное!',
  },
  sun_scale_line: {
    id: 'sun_scale_line',
    mood: 'amazed',
    text: 'Поперёк Солнца встанут 109 наших Земель в один ряд!',
  },
  sun_core_found: {
    id: 'sun_core_found',
    mood: 'amazed',
    text: 'Сердце Солнца! Тут 15 миллионов градусов — здесь рождается свет и тепло!',
  },
  sun_hint: {
    id: 'sun_hint',
    mood: 'thinking',
    text: 'Поставь Землю на зелёную полоску или нажми кнопку размера сверху!',
  },
  sun_too_hot: {
    id: 'sun_too_hot',
    mood: 'thinking',
    text: 'Жарко — вода кипит в пар! Отодвинь Землю правее!',
  },
  sun_too_cold: {
    id: 'sun_too_cold',
    mood: 'thinking',
    text: 'Холодно — вода замёрзла в лёд! Подвинь Землю левее!',
  },
  sun_zone_found: {
    id: 'sun_zone_found',
    mood: 'happy',
    text: 'В самый раз! Здесь вода жидкая — поэтому на Земле есть моря и жизнь!',
  },
  sun_scale_wow: {
    id: 'sun_scale_wow',
    mood: 'amazed',
    text: 'Внутри Солнца поместится больше миллиона наших Земель!',
  },

  // mars (planets)
  mars_arrive: {
    id: 'mars_arrive',
    mood: 'curious',
    text: 'Жми на светящийся камень или «Вода» — поищем, где раньше текла река!',
  },
  mars_hint: {
    id: 'mars_hint',
    mood: 'thinking',
    text: 'Жми «Лазер», чтобы изучить камень, или «Вода», чтобы найти древний лёд!',
  },
  mars_need_scan: {
    id: 'mars_need_scan',
    mood: 'curious',
    text: 'Сначала нажми на светящийся камень или «Лазер»!',
  },
  mars_rock_rust: {
    id: 'mars_rock_rust',
    mood: 'happy',
    text: 'Лазер увидел ржавчину! Марс рыжий из-за ржавой пыли, а ещё там мороз!',
  },
  mars_water_found: {
    id: 'mars_water_found',
    mood: 'amazed',
    text: 'Нашли лёд и след воды! Давно-давно по этому руслу текла настоящая река!',
  },
  mars_drill_basalt: {
    id: 'mars_drill_basalt',
    mood: 'thinking',
    text: 'Тут твёрдый камень! Поищи воду в светлой полосе древней реки!',
  },
  mars_storm_on: {
    id: 'mars_storm_on',
    mood: 'curious',
    text: 'Буря! Пыль закрыла солнечные крылья — заряд падает!',
  },
  mars_clear: {
    id: 'mars_clear',
    mood: 'happy',
    text: 'Снова солнечно! Крылья ловят свет и заряжают марсоход!',
  },
  mars_wake: {
    id: 'mars_wake',
    mood: 'happy',
    text: 'Марсоход зарядился, проснулся и готов ехать дальше!',
  },
  mars_rover_sleep: {
    id: 'mars_rover_sleep',
    mood: 'thinking',
    text: 'Робот уснул, чтобы сберечь батарейку! Нажми солнышко сверху!',
  },
  mars_sleep_tap: {
    id: 'mars_sleep_tap',
    mood: 'thinking',
    text: 'Он отдыхает в тихом сне. Нажми солнышко, чтобы разбудить!',
  },

  // mercury (planets / physics)
  mercury_arrive: {
    id: 'mercury_arrive',
    mood: 'curious',
    text: 'Крути ползунок! На Меркурии нет воздуха — сравни жаркий день и ледяную ночь!',
  },
  mercury_day: {
    id: 'mercury_day',
    mood: 'amazed',
    text: 'Ого, плюс 430 градусов! Солнце печёт прямо в голый камень!',
  },
  mercury_night: {
    id: 'mercury_night',
    mood: 'curious',
    text: 'Брр, минус 180! Без воздуха тепло сразу улетело в космос!',
  },
  mercury_ice: {
    id: 'mercury_ice',
    mood: 'amazed',
    text: 'Сюрприз! В глубоком кратере на полюсе вечная тень — там спрятан лёд!',
  },
  mercury_jump: {
    id: 'mercury_jump',
    mood: 'happy',
    text: 'Прыгаешь почти как на Марсе — Меркурий маленький и тянет слабее Земли!',
  },
  mercury_hint: {
    id: 'mercury_hint',
    mood: 'thinking',
    text: 'Подвигай ползунок «День-Ночь», потом проверь кратер со льдом!',
  },

  // venus (planets / physics)
  venus_arrive: {
    id: 'venus_arrive',
    mood: 'curious',
    text: 'Двигай ползунок облаков! Смотри, как они запирают лучи тепла внутри!',
  },
  venus_thin: {
    id: 'venus_thin',
    mood: 'happy',
    text: 'Когда облаков мало, тепло свободно улетает обратно в космос!',
  },
  venus_thick: {
    id: 'venus_thick',
    mood: 'amazed',
    text: 'Толстое одеяло! Лучи попали внутрь и застряли — вот почему там плюс 465!',
  },
  venus_radar: {
    id: 'venus_radar',
    mood: 'amazed',
    text: 'Радар просветил тучи! Под облаками Венеры горят вулканы!',
  },
  venus_reverse: {
    id: 'venus_reverse',
    mood: 'curious',
    text: 'Чудо! Венера крутится наоборот — Солнце там встаёт с другой стороны!',
  },
  venus_hint: {
    id: 'venus_hint',
    mood: 'thinking',
    text: 'Добавь облаков и нажми «Радар», чтобы увидеть вулканы!',
  },

  // jupiter (planets / physics)
  jupiter_arrive: {
    id: 'jupiter_arrive',
    mood: 'curious',
    text: 'Это великан Юпитер! Покрути шторм или включи космический щит!',
  },
  jupiter_compare: {
    id: 'jupiter_compare',
    mood: 'amazed',
    text: 'Смотри! Вся наша Земля легко поместилась внутри красного шторма!',
  },
  jupiter_lightning: {
    id: 'jupiter_lightning',
    mood: 'amazed',
    text: 'Бам! Молнии на Юпитере в сотни раз больше земных!',
  },
  jupiter_shield_mode: {
    id: 'jupiter_shield_mode',
    mood: 'curious',
    text: 'Нажми «Астероид» — смотри, как Юпитер своим притяжением бережёт Землю!',
  },
  jupiter_shield_save: {
    id: 'jupiter_shield_save',
    mood: 'happy',
    text: 'Поймал! Сильное притяжение Юпитера увело камень мимо Земли!',
  },
  jupiter_hint: {
    id: 'jupiter_hint',
    mood: 'thinking',
    text: 'Нажми «Земля» для сравнения или переключи на «Щит» и запусти камень!',
  },

  // saturn (planets / physics)
  saturn_arrive: {
    id: 'saturn_arrive',
    mood: 'curious',
    text: 'Посмотри на кольца из льдинок! А потом кинь Сатурн в космический океан!',
  },
  saturn_shepherd: {
    id: 'saturn_shepherd',
    mood: 'amazed',
    text: 'Маленькая луна-пастух разгоняет льдинки и рисует чистую дорожку!',
  },
  saturn_ocean_intro: {
    id: 'saturn_ocean_intro',
    mood: 'curious',
    text: 'Кидай планеты в океан! Кто утонет, а кто всплывёт?',
  },
  saturn_sink: {
    id: 'saturn_sink',
    mood: 'thinking',
    text: 'Бульк — утонула! Каменная планета тяжелее воды.',
  },
  saturn_float: {
    id: 'saturn_float',
    mood: 'amazed',
    text: 'Всплыл! Сатурн сделан из очень лёгкого газа — он легче воды!',
  },
  saturn_hint: {
    id: 'saturn_hint',
    mood: 'thinking',
    text: 'Включи луну-пастуха или переключи на «Океан» и брось Сатурн!',
  },

  // uranus (planets / deep_space)
  uranus_arrive: {
    id: 'uranus_arrive',
    mood: 'curious',
    text: 'Наклони ось Урана до 98 градусов — он буквально лежит на боку!',
  },
  uranus_tilt: {
    id: 'uranus_tilt',
    mood: 'amazed',
    text: 'Вот это наклон! Теперь Уран не крутится, а катится по орбите на боку!',
  },
  uranus_season: {
    id: 'uranus_season',
    mood: 'curious',
    text: 'Прошло 42 года! Полюс, где была ночь, повернулся к Солнцу — там наступило лето!',
  },
  uranus_wind: {
    id: 'uranus_wind',
    mood: 'amazed',
    text: 'Ледяная метель из газа метана — поэтому Уран такой красивый и голубой!',
  },
  uranus_hint: {
    id: 'uranus_hint',
    mood: 'thinking',
    text: 'Двигай ползунок наклона и нажми кнопку смены сезона!',
  },

  // neptune (planets / deep_space)
  neptune_arrive: {
    id: 'neptune_arrive',
    mood: 'curious',
    text: 'Разгони ветер быстрее самолёта и включи алмазный дождь!',
  },
  neptune_supersonic: {
    id: 'neptune_supersonic',
    mood: 'amazed',
    text: 'Обгон! Ветер на Нептуне дует 2 100 километров в час — быстрее самолёта!',
  },
  neptune_diamonds: {
    id: 'neptune_diamonds',
    mood: 'amazed',
    text: 'Алмазный дождь! В глубине Нептуна от сжатия растут настоящие алмазы!',
  },
  neptune_hint: {
    id: 'neptune_hint',
    mood: 'thinking',
    text: 'Потяни ветер вправо до предела и нажми кнопку с алмазом!',
  },

  // HQ Dad message
  hq_incoming: {
    id: 'hq_incoming',
    mood: 'dad-transmission',
    text: 'Капитан {captainName}, сообщение от папы!',
  },
};

export function getOrbiLine(key: string): OrbiScriptLine {
  return (
    ORBI_SCRIPTS[key] ?? {
      id: key,
      mood: 'idle',
      text: 'Давай проверим, что получится дальше!',
    }
  );
}
