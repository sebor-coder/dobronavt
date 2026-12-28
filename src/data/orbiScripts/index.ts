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
    text: 'Привет! Я {droidName}. Помоги выполнить 4 космических задания! Как тебя звать, Капитан?',
  },
  map_welcome: {
    id: 'map_welcome',
    mood: 'happy',
    text: 'Погнали, Капитан {captainName}! Нажми на любую из 4 планет, чтобы выполнить задание.',
  },
  map_idle_hint: {
    id: 'map_idle_hint',
    mood: 'curious',
    text: 'Попробуй нажать на Землю или Солнце — там ждут классные опыты!',
  },
  map_return: {
    id: 'map_return',
    mood: 'happy',
    text: 'С возвращением, Капитан {captainName}! Выбирай следующую планету.',
  },
  map_hyperjump_ready: {
    id: 'map_hyperjump_ready',
    mood: 'amazed',
    text: 'Ура, 4 из 4! Гиперпрыжок заряжен — жми кнопку сверху, Капитан {captainName}!',
  },
  map_soft_warning: {
    id: 'map_soft_warning',
    mood: 'thinking',
    text: 'Капитан {captainName}, через пару минут пора на зарядку. Спокойно заканчивай опыт!',
  },
  map_recharge_choose: {
    id: 'map_recharge_choose',
    mood: 'happy',
    text: 'Выбери, о каком открытии ты расскажешь папе!',
  },
  map_recharge_sleep: {
    id: 'map_recharge_sleep',
    mood: 'sleeping',
    text: 'Всё сохранено. Я иду на зарядку, а ты — отдохнуть. До встречи!',
  },

  // earth-iss (rocketry) — simple 7yo Russian, unmanned test
  earth_arrive: {
    id: 'earth_arrive',
    mood: 'curious',
    text: 'Выбери ракету справа и жми «ПУСК!» Выведем её на зелёное кольцо к МКС!',
  },
  earth_hint: {
    id: 'earth_hint',
    mood: 'thinking',
    text: 'Выбери «К МКС», поставь наклон вбок и жми большую кнопку «ПУСК!»',
  },
  earth_fail_arc: {
    id: 'earth_fail_arc',
    mood: 'thinking',
    text: 'Мягкий спуск на парашюте! Подвинь «Наклон» левее вбок или добавь «Мощность»!',
  },
  earth_fail_vertical: {
    id: 'earth_fail_vertical',
    mood: 'curious',
    text: 'Взлетела высоко, но упала обратно! Подвинь «Наклон» левее — ракете нужен быстрый разгон вбок!',
  },
  earth_fail_heavy: {
    id: 'earth_fail_heavy',
    mood: 'amazed',
    text: 'Ракета тяжеловата! Выбери «К МКС» или добавь «Мощность» справа!',
  },
  earth_wow_escape: {
    id: 'earth_wow_escape',
    mood: 'amazed',
    text: 'Ого, ракета умчалась к другим планетам! Чтобы остаться у МКС — убавь «Мощность»!',
  },
  earth_wow_orbit: {
    id: 'earth_wow_orbit',
    mood: 'happy',
    text: 'Ура! Ракета на зелёном кольце рядом с МКС! Команда передаёт тебе привет!',
  },

  // moon (physics) — calm scientific model
  moon_arrive: {
    id: 'moon_arrive',
    mood: 'curious',
    text: 'Жми «СБРОСИТЬ» и смотри, кто упадёт быстрее — молоток или перо! Потом переключи на Луну.',
  },
  moon_drop_intro: {
    id: 'moon_drop_intro',
    mood: 'curious',
    text: 'Жми «СБРОСИТЬ» и смотри, кто упадёт быстрее — молоток или перо! Потом переключи на Луну.',
  },
  moon_crater_intro: {
    id: 'moon_crater_intro',
    mood: 'curious',
    text: 'Нажми на Луну, выбери камень справа и жми «БРОСИТЬ КАМЕНЬ»!',
  },
  moon_hint: {
    id: 'moon_hint',
    mood: 'thinking',
    text: 'Сравни Землю и Луну, а потом нажми «Кратеры» сверху и брось камень!',
  },
  moon_feather_earth: {
    id: 'moon_feather_earth',
    mood: 'thinking',
    text: 'На Земле перо отстало — ему мешал воздух. Теперь переключи на Луну и нажми «СБРОСИТЬ»!',
  },
  moon_feather_moon: {
    id: 'moon_feather_moon',
    mood: 'amazed',
    text: 'Упали вместе! На Луне нет воздуха, поэтому перо не отстаёт от молотка!',
  },
  moon_oblique_round: {
    id: 'moon_oblique_round',
    mood: 'curious',
    text: 'Ого! Камень летел наискосок, а ямка всё равно почти круглая!',
  },
  moon_crater_done: {
    id: 'moon_crater_done',
    mood: 'happy',
    text: 'Вот это кратер! Попробуй выбрать камень побольше или бросить его наискосок!',
  },

  // sun (deep_space) — crystal-clear 7yo tasks
  sun_arrive: {
    id: 'sun_arrive',
    mood: 'curious',
    text: 'Двигай ползунок внизу! Найди зелёную зону, где воде на Земле не жарко и не холодно.',
  },
  sun_zone_intro: {
    id: 'sun_zone_intro',
    mood: 'curious',
    text: 'Двигай ползунок внизу! Найди зелёную зону, где воде на Земле не жарко и не холодно.',
  },
  sun_scale_intro: {
    id: 'sun_scale_intro',
    mood: 'curious',
    text: 'Смотри! Каждый голубой шарик — это наша Земля. Жми кнопки внизу и сравни размеры!',
  },
  sun_scale_line: {
    id: 'sun_scale_line',
    mood: 'amazed',
    text: 'Ого! Поперёк Солнца поместится целых 109 наших планет Земля в один ряд!',
  },
  sun_core_found: {
    id: 'sun_core_found',
    mood: 'amazed',
    text: 'Это самое сердце Солнца! Тут 15 миллионов градусов — здесь рождается свет и тепло!',
  },
  sun_hint: {
    id: 'sun_hint',
    mood: 'thinking',
    text: 'Подвинь Землю в зелёную зону или нажми «Сколько Земель?» сверху!',
  },
  sun_too_hot: {
    id: 'sun_too_hot',
    mood: 'thinking',
    text: 'На модели вода стала паром! Слишком близко — подвинь ползунок правее!',
  },
  sun_too_cold: {
    id: 'sun_too_cold',
    mood: 'thinking',
    text: 'Брр, вода замёрзла в лёд! Слишком далеко — подвинь ползунок левее!',
  },
  sun_zone_found: {
    id: 'sun_zone_found',
    mood: 'happy',
    text: 'Ура! Зелёная зона найдена — здесь воде не жарко и не холодно, как дома на Земле!',
  },
  sun_scale_wow: {
    id: 'sun_scale_wow',
    mood: 'amazed',
    text: 'Внутри Солнца поместится больше миллиона наших Земель! Вот это гигант!',
  },

  // mars (planets) — caring rover assistant + quiet sleep
  mars_arrive: {
    id: 'mars_arrive',
    mood: 'curious',
    text: 'Нажми на светящийся камень — марсоход сам подъедет и изучит его! Или жми «ЛАЗЕР» и «РАДАР ВОДЫ» внизу!',
  },
  mars_hint: {
    id: 'mars_hint',
    mood: 'thinking',
    text: 'Нажми на светящийся камень, а потом жми «ЛАЗЕР» или «РАДАР ВОДЫ» справа!',
  },
  mars_need_scan: {
    id: 'mars_need_scan',
    mood: 'curious',
    text: 'Сначала нажми на светящийся камень на грунте, а потом жми «ЛАЗЕР»!',
  },
  mars_rock_rust: {
    id: 'mars_rock_rust',
    mood: 'happy',
    text: 'Готово! Марс рыжий из-за ржавчины в пыли. А ещё там очень холодно!',
  },
  mars_water_found: {
    id: 'mars_water_found',
    mood: 'amazed',
    text: 'Ура, нашли след воды! Давно-давно здесь текла река!',
  },
  mars_drill_basalt: {
    id: 'mars_drill_basalt',
    mood: 'thinking',
    text: 'Камень очень твёрдый! Поищи по радару светлую полосу — там мягкий грунт.',
  },
  mars_storm_on: {
    id: 'mars_storm_on',
    mood: 'curious',
    text: 'Поднялась пыль! Она закрывает солнце от батареи — смотри на заряд сверху!',
  },
  mars_clear: {
    id: 'mars_clear',
    mood: 'happy',
    text: 'Пыль улеглась — солнечные крылья снова заряжают марсоход!',
  },
  mars_wake: {
    id: 'mars_wake',
    mood: 'happy',
    text: 'Солнце снова светит! Марсоход зарядился, проснулся и готов ехать дальше!',
  },
  mars_rover_sleep: {
    id: 'mars_rover_sleep',
    mood: 'thinking',
    text: 'Включаю тихий сон, чтобы беречь заряд! Нажми «Ясно» сверху, чтобы разбудить.',
  },
  mars_sleep_tap: {
    id: 'mars_sleep_tap',
    mood: 'thinking',
    text: 'Марсоход отдыхает в тихом сне. Нажми «Ясно» сверху, чтобы его зарядить!',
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
      text: 'Давай проверим, что получится дальше, Капитан {captainName}!',
    }
  );
}
