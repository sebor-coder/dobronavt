import type { OrbiMood } from '@/types';

export interface OrbiScriptLine {
  id: string;
  mood: OrbiMood;
  text: string;
}

export const ORBI_SCRIPTS: Record<string, OrbiScriptLine> = {
  // Onboarding & maps
  onb_welcome: {
    id: 'onb_welcome',
    mood: 'happy',
    text: 'Привет! Я {droidName}. Отправимся в космическую экспедицию? Как тебя зовут, Капитан?',
  },
  map_welcome: {
    id: 'map_welcome',
    mood: 'happy',
    text: 'Вперёд, Капитан {captainName}! Вся Солнечная система и дальний космос открыты — выбирай любой мир!',
  },
  map_idle_hint: {
    id: 'map_idle_hint',
    mood: 'curious',
    text: 'Крути космос и нажимай на любую планету — можно прямо на полоске внизу!',
  },
  map_return: {
    id: 'map_return',
    mood: 'happy',
    text: 'С возвращением, Капитан {captainName}! Выбирай следующий мир.',
  },
  map_hyperjump_ready: {
    id: 'map_hyperjump_ready',
    mood: 'amazed',
    text: 'Ура! Дальний космос ждёт — нажимай кнопку сверху, Капитан {captainName}!',
  },
  deep_space_welcome: {
    id: 'deep_space_welcome',
    mood: 'amazed',
    text: 'Добро пожаловать в дальний космос! Здесь чёрная дыра, туманность, экзопланета и целая галактика!',
  },
  deep_space_hint: {
    id: 'deep_space_hint',
    mood: 'curious',
    text: 'Выбирай любой объект на карте или на полоске внизу — там ждут удивительные опыты!',
  },
  map_soft_warning: {
    id: 'map_soft_warning',
    mood: 'thinking',
    text: 'Осталась пара минут до подзарядки. Спокойно заканчивай опыт!',
  },
  map_recharge_choose: {
    id: 'map_recharge_choose',
    mood: 'happy',
    text: 'Выбери, о каком открытии ты расскажешь папе!',
  },
  map_recharge_sleep: {
    id: 'map_recharge_sleep',
    mood: 'sleeping',
    text: 'Всё сохранено. Я иду на подзарядку, а ты — отдохнуть. До встречи!',
  },

  // Quick interactive wonder taps inside ObjectInspect
  inspect_wonder_sun: {
    id: 'inspect_wonder_sun',
    mood: 'amazed',
    text: 'Солнечная вспышка! Солнце дарит свет и тепло всем планетам вокруг!',
  },
  inspect_wonder_mercury: {
    id: 'inspect_wonder_mercury',
    mood: 'curious',
    text: 'У Меркурия нет воздуха — днём там пекло, а ночью сильный мороз!',
  },
  inspect_wonder_venus: {
    id: 'inspect_wonder_venus',
    mood: 'amazed',
    text: 'Облака Венеры расступились! Под ними прячутся тысячи вулканов!',
  },
  'inspect_wonder_earth-iss': {
    id: 'inspect_wonder_earth-iss',
    mood: 'happy',
    text: 'Смотри, полярное сияние! Атмосфера Земли защищает нас от космоса!',
  },
  inspect_wonder_moon: {
    id: 'inspect_wonder_moon',
    mood: 'curious',
    text: 'Луна управляет приливами океанов на Земле! Нажми ещё раз!',
  },
  inspect_wonder_mars: {
    id: 'inspect_wonder_mars',
    mood: 'happy',
    text: 'Пылевой вихрь на Марсе! Вся планета рыжая из-за ржавой пыли!',
  },
  inspect_wonder_jupiter: {
    id: 'inspect_wonder_jupiter',
    mood: 'amazed',
    text: 'Гигантская молния! Внутри Юпитера поместится больше тысячи наших Земель!',
  },
  inspect_wonder_saturn: {
    id: 'inspect_wonder_saturn',
    mood: 'amazed',
    text: 'Блеск! Кольца Сатурна состоят из миллионов летающих льдинок!',
  },
  inspect_wonder_uranus: {
    id: 'inspect_wonder_uranus',
    mood: 'curious',
    text: 'Уран катится на боку! Его кольца стоят почти вертикально!',
  },
  inspect_wonder_neptune: {
    id: 'inspect_wonder_neptune',
    mood: 'amazed',
    text: 'Ух, какой ураган! На Нептуне ветер быстрее самолёта!',
  },
  'inspect_wonder_black-hole': {
    id: 'inspect_wonder_black-hole',
    mood: 'amazed',
    text: 'Ого! Притяжение чёрной дыры настолько сильное, что она гнёт даже лучи света!',
  },
  inspect_wonder_nebula: {
    id: 'inspect_wonder_nebula',
    mood: 'amazed',
    text: 'Облако засияло! Внутри туманностей прямо сейчас рождаются новые звёзды!',
  },
  inspect_wonder_exoplanet: {
    id: 'inspect_wonder_exoplanet',
    mood: 'curious',
    text: 'У других звёзд тысячи далёких планет — давай создадим свою!',
  },
  inspect_wonder_galaxy: {
    id: 'inspect_wonder_galaxy',
    mood: 'amazed',
    text: 'В одной галактике миллиарды звёзд! Наш Млечный Путь тоже такой огромный!',
  },

  // earth-iss (rocketry)
  earth_arrive: {
    id: 'earth_arrive',
    mood: 'curious',
    text: 'МКС — это космический дом на орбите Земли. Сделай дугу зелёной и жми «ПУСК!»',
  },
  earth_hint: {
    id: 'earth_hint',
    mood: 'thinking',
    text: 'Выбери ракету «МКС» и наклони её вбок, пока дуга не станет зелёной!',
  },
  earth_fail_arc: {
    id: 'earth_fail_arc',
    mood: 'thinking',
    text: 'Ракета спустилась на парашюте — не хватило скорости вбок! Добавь мощности двигателю или наклони левее.',
  },
  earth_fail_vertical: {
    id: 'earth_fail_vertical',
    mood: 'curious',
    text: 'Прямо вверх — и обратно вниз! Чтобы остаться на орбите, ракета должна быстро лететь вбок вокруг Земли!',
  },
  earth_fail_heavy: {
    id: 'earth_fail_heavy',
    mood: 'amazed',
    text: 'Слишком тяжело! Выбери ракету «МКС» или добавь мощности двигателю!',
  },
  earth_wow_escape: {
    id: 'earth_wow_escape',
    mood: 'amazed',
    text: 'Ого, ракета умчалась к другим планетам! Убавь мощность, чтобы остаться рядом с МКС.',
  },
  earth_wow_orbit: {
    id: 'earth_wow_orbit',
    mood: 'happy',
    text: 'Есть орбита! Ракета летит вбок так быстро, что постоянно облетает Землю рядом с МКС!',
  },

  // moon (physics)
  moon_arrive: {
    id: 'moon_arrive',
    mood: 'curious',
    text: 'Нажми «СБРОСИТЬ»! Кто упадёт быстрее: тяжёлый молоток или лёгкое перо?',
  },
  moon_drop_intro: {
    id: 'moon_drop_intro',
    mood: 'curious',
    text: 'Сравни Землю и Луну! Посмотри, как воздух мешает перу на Земле.',
  },
  moon_crater_intro: {
    id: 'moon_crater_intro',
    mood: 'curious',
    text: 'Нажми на поверхность Луны и брось камень — увидишь, как появляются кратеры!',
  },
  moon_hint: {
    id: 'moon_hint',
    mood: 'thinking',
    text: 'Сбрось перо на Земле и на Луне, а потом нажми «ПРЫГНУТЬ!»',
  },
  moon_feather_earth: {
    id: 'moon_feather_earth',
    mood: 'thinking',
    text: 'Видишь голубой воздух? Он держит перо, как парашют! Теперь переключи на Луну!',
  },
  moon_feather_moon: {
    id: 'moon_feather_moon',
    mood: 'amazed',
    text: 'Они упали вместе! На Луне нет воздуха — ничто не тормозит перо!',
  },
  moon_jump_wow: {
    id: 'moon_jump_wow',
    mood: 'amazed',
    text: 'Вот это прыжок! Луна притягивает в 6 раз слабее Земли — можно перепрыгнуть целый дом!',
  },
  moon_oblique_round: {
    id: 'moon_oblique_round',
    mood: 'curious',
    text: 'Камень летел наискосок, а кратер всё равно круглый — при ударе пыль разлетается во все стороны!',
  },
  moon_crater_done: {
    id: 'moon_crater_done',
    mood: 'happy',
    text: 'Кратер готов! На Луне нет ветра и дождя, поэтому такие воронки остаются на миллионы лет!',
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
    text: 'Подвигай Землю ближе и дальше от Солнца — посмотри, что станет с водой!',
  },
  sun_scale_intro: {
    id: 'sun_scale_intro',
    mood: 'curious',
    text: 'Голубой шарик — это наша Земля. Нажимай кнопки и сравни размеры!',
  },
  sun_scale_line: {
    id: 'sun_scale_line',
    mood: 'amazed',
    text: 'Поперёк Солнца поместятся 109 наших Земель в один ряд!',
  },
  sun_core_found: {
    id: 'sun_core_found',
    mood: 'amazed',
    text: 'Это ядро Солнца! Здесь 15 миллионов градусов — тут рождаются свет и тепло!',
  },
  sun_hint: {
    id: 'sun_hint',
    mood: 'thinking',
    text: 'Поставь Землю в зелёную полоску или открой вкладку «Размер» сверху!',
  },
  sun_too_hot: {
    id: 'sun_too_hot',
    mood: 'thinking',
    text: 'Слишком жарко — вода превратилась в пар! Отодвинь Землю правее!',
  },
  sun_too_cold: {
    id: 'sun_too_cold',
    mood: 'thinking',
    text: 'Слишком холодно — вода замёрзла! Подвинь Землю левее!',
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
    text: 'Нажми на светящийся камень или кнопку «Вода» — поищем следы древней реки!',
  },
  mars_hint: {
    id: 'mars_hint',
    mood: 'thinking',
    text: 'Нажми «Лазер», чтобы изучить камень, или «Вода», чтобы найти древний лёд!',
  },
  mars_need_scan: {
    id: 'mars_need_scan',
    mood: 'curious',
    text: 'Сначала нажми на светящийся камень или кнопку «Лазер»!',
  },
  mars_rock_rust: {
    id: 'mars_rock_rust',
    mood: 'happy',
    text: 'Лазер нашёл ржавчину! Марс рыжий из-за ржавой пыли, а ещё там очень холодно!',
  },
  mars_water_found: {
    id: 'mars_water_found',
    mood: 'amazed',
    text: 'Мы нашли лёд и след воды! Давно-давно по этому руслу текла настоящая река!',
  },
  mars_drill_basalt: {
    id: 'mars_drill_basalt',
    mood: 'thinking',
    text: 'Здесь твёрдый камень! Поищи воду в светлой полосе древней реки!',
  },
  mars_storm_on: {
    id: 'mars_storm_on',
    mood: 'curious',
    text: 'Поднялась буря! Пыль закрыла солнечные панели — заряд падает!',
  },
  mars_clear: {
    id: 'mars_clear',
    mood: 'happy',
    text: 'Снова солнечно! Панели ловят свет и заряжают марсоход!',
  },
  mars_wake: {
    id: 'mars_wake',
    mood: 'happy',
    text: 'Марсоход зарядился, проснулся и готов ехать дальше!',
  },
  mars_rover_sleep: {
    id: 'mars_rover_sleep',
    mood: 'thinking',
    text: 'Марсоход уснул, чтобы сберечь батарейку! Нажми «Ясно» сверху, чтобы разбудить.',
  },
  mars_sleep_tap: {
    id: 'mars_sleep_tap',
    mood: 'thinking',
    text: 'Он отдыхает в тихом сне. Нажми «Ясно», чтобы его зарядить!',
  },

  // mercury
  mercury_arrive: {
    id: 'mercury_arrive',
    mood: 'curious',
    text: 'Двигай ползунок! На Меркурии нет воздуха — сравни жаркий день и ледяную ночь!',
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
    text: 'Подвигай ползунок «День и ночь», а потом проверь полюс со льдом!',
  },

  // venus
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
    text: 'Толстое одеяло! Лучи попали внутрь и застряли — поэтому там плюс 465!',
  },
  venus_radar: {
    id: 'venus_radar',
    mood: 'amazed',
    text: 'Радар просветил тучи! Под облаками Венеры горят вулканы!',
  },
  venus_reverse: {
    id: 'venus_reverse',
    mood: 'curious',
    text: 'Вот это да! Венера крутится в обратную сторону — Солнце там встаёт на западе!',
  },
  venus_hint: {
    id: 'venus_hint',
    mood: 'thinking',
    text: 'Добавь облаков и нажми «Радар», чтобы увидеть вулканы!',
  },

  // jupiter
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
    text: 'Нажми «Астероид» — посмотри, как Юпитер своим притяжением бережёт Землю!',
  },
  jupiter_shield_save: {
    id: 'jupiter_shield_save',
    mood: 'happy',
    text: 'Увёл в сторону! Сильное притяжение Юпитера отклонило камень мимо Земли!',
  },
  jupiter_hint: {
    id: 'jupiter_hint',
    mood: 'thinking',
    text: 'Нажми «Сравнить» или переключись на «Щит» и запусти астероид!',
  },

  // saturn
  saturn_arrive: {
    id: 'saturn_arrive',
    mood: 'curious',
    text: 'Посмотри на кольца из льдинок! А потом опусти Сатурн в космический океан!',
  },
  saturn_shepherd: {
    id: 'saturn_shepherd',
    mood: 'amazed',
    text: 'Маленькая луна-пастух разгоняет льдинки и прорезает чистую дорожку!',
  },
  saturn_ocean_intro: {
    id: 'saturn_ocean_intro',
    mood: 'curious',
    text: 'Опускай планеты в океан! Кто утонет, а кто всплывёт?',
  },
  saturn_sink: {
    id: 'saturn_sink',
    mood: 'thinking',
    text: 'Бульк — утонула! Каменная планета тяжелее воды.',
  },
  saturn_float: {
    id: 'saturn_float',
    mood: 'amazed',
    text: 'Всплыл! Сатурн состоит из очень лёгкого газа — он легче воды!',
  },
  saturn_hint: {
    id: 'saturn_hint',
    mood: 'thinking',
    text: 'Запусти луну-пастуха или открой вкладку «Океан» и проверь Сатурн!',
  },

  // uranus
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

  // neptune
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
    text: 'Алмазный дождь! В глубине Нептуна от огромного давления образуются настоящие алмазы!',
  },
  neptune_hint: {
    id: 'neptune_hint',
    mood: 'thinking',
    text: 'Потяни ветер вправо до предела и нажми кнопку с алмазом!',
  },

  // black-hole (deep_space)
  black_hole_arrive: {
    id: 'black_hole_arrive',
    mood: 'curious',
    text: 'Пусти луч света мимо чёрной дыры! Посмотри, как сильное притяжение его изгибает!',
  },
  black_hole_bend: {
    id: 'black_hole_bend',
    mood: 'amazed',
    text: 'Вот это да! Луч света обогнул чёрную дыру, как мяч на повороте!',
  },
  black_hole_capture: {
    id: 'black_hole_capture',
    mood: 'curious',
    text: 'Луч подошёл слишком близко и не смог выбраться! Это граница невозврата.',
  },
  black_hole_massive: {
    id: 'black_hole_massive',
    mood: 'amazed',
    text: 'Чёрная дыра стала тяжелее — теперь она искривляет свет ещё сильнее!',
  },
  black_hole_hint: {
    id: 'black_hole_hint',
    mood: 'thinking',
    text: 'Подвигай высоту луча и нажми «Пустить луч»!',
  },

  // nebula (deep_space)
  nebula_arrive: {
    id: 'nebula_arrive',
    mood: 'curious',
    text: 'Сжимай космическое облако ползунком — прямо на твоих глазах родится новая звезда!',
  },
  nebula_born: {
    id: 'nebula_born',
    mood: 'amazed',
    text: 'Ура, зажглась новая звезда! Попробуй поменять её цвет справа!',
  },
  nebula_red: {
    id: 'nebula_red',
    mood: 'happy',
    text: 'Красный карлик! Небольшая прохладная звезда — она светит невероятно долго!',
  },
  nebula_yellow: {
    id: 'nebula_yellow',
    mood: 'happy',
    text: 'Жёлтая звезда — совсем как наше родное Солнце!',
  },
  nebula_blue: {
    id: 'nebula_blue',
    mood: 'amazed',
    text: 'Голубой гигант! Огромная и очень горячая звезда!',
  },
  nebula_hint: {
    id: 'nebula_hint',
    mood: 'thinking',
    text: 'Тяни ползунок сжатия вправо до конца, чтобы зажечь звезду!',
  },

  // exoplanet (deep_space)
  exoplanet_arrive: {
    id: 'exoplanet_arrive',
    mood: 'curious',
    text: 'Собери свою планету у далёкой звезды! Выбери поверхность, кольца и луны.',
  },
  exoplanet_scan_life: {
    id: 'exoplanet_scan_life',
    mood: 'happy',
    text: 'Отличный мир! Тут есть вода и воздух — космонавтам понравилось бы!',
  },
  exoplanet_scan_cold: {
    id: 'exoplanet_scan_cold',
    mood: 'curious',
    text: 'Здесь очень холодно и сплошной лёд — зато можно кататься на коньках!',
  },
  exoplanet_scan_lava: {
    id: 'exoplanet_scan_lava',
    mood: 'amazed',
    text: 'Ого, кругом горячая лава! Здесь жить рано — планете нужно остыть.',
  },
  exoplanet_moons: {
    id: 'exoplanet_moons',
    mood: 'happy',
    text: 'Красота! У твоей планеты теперь есть верные спутники!',
  },
  exoplanet_hint: {
    id: 'exoplanet_hint',
    mood: 'thinking',
    text: 'Выбери поверхность, добавь кольца и нажми «Сканер»!',
  },

  // galaxy (deep_space)
  galaxy_arrive: {
    id: 'galaxy_arrive',
    mood: 'curious',
    text: 'Это целый город из звёзд! Меняй форму галактики и найди, где живёт наше Солнце!',
  },
  galaxy_home: {
    id: 'galaxy_home',
    mood: 'happy',
    text: 'Мы здесь! Солнце и Земля живут в одном из рукавов галактики Млечный Путь!',
  },
  galaxy_shape: {
    id: 'galaxy_shape',
    mood: 'amazed',
    text: 'В космосе бывают галактики самых разных форм — спиральные, круглые и кольцевые!',
  },
  galaxy_fast: {
    id: 'galaxy_fast',
    mood: 'happy',
    text: 'Звёзды кружатся в танце! На самом деле один оборот Солнца занимает миллионы лет.',
  },
  galaxy_hint: {
    id: 'galaxy_hint',
    mood: 'thinking',
    text: 'Переключай форму справа и нажми кнопку «Где мы?»!',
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
