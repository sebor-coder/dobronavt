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
    text: 'Привет! Я {droidName} — твой напарник по космической экспедиции. Как тебя звать, Капитан?',
  },
  map_welcome: {
    id: 'map_welcome',
    mood: 'happy',
    text: 'Связь в порядке, Капитан {captainName}! Рядом открыты четыре мира — выбирай любой.',
  },
  map_idle_hint: {
    id: 'map_idle_hint',
    mood: 'curious',
    text: 'Если не знаешь, с чего начать, нажми на маячок рядом с Землёй или Луной — там много опытов!',
  },
  map_return: {
    id: 'map_return',
    mood: 'happy',
    text: 'С возвращением на орбиту, Капитан {captainName}! Куда полетим дальше?',
  },
  map_hyperjump_ready: {
    id: 'map_hyperjump_ready',
    mood: 'amazed',
    text: 'Ого, четыре из четырёх! Батарея гиперпрыжка заряжена — ты Старший Капитан, {captainName}!',
  },
  map_soft_warning: {
    id: 'map_soft_warning',
    mood: 'thinking',
    text: 'Капитан {captainName}, у нас осталось пару минут до солнечной подзарядки. Закончим опыт спокойно!',
  },
  map_recharge_choose: {
    id: 'map_recharge_choose',
    mood: 'happy',
    text: 'Выбери одно открытие дня для рассказа папе — я положу его на главную полку Журнала!',
  },
  map_recharge_sleep: {
    id: 'map_recharge_sleep',
    mood: 'sleeping',
    text: 'Всё сохранено. Мне пора на солнечную подзарядку, а твоим глазам — на настоящий мир. До встречи!',
  },

  // earth-iss (rocketry) — Growth Mindset + Unmanned test
  earth_arrive: {
    id: 'earth_arrive',
    mood: 'curious',
    text: 'Капитан {captainName}, сначала проверяем ракету без экипажа — на дроне «Проба-1». Выведем её к МКС?',
  },
  earth_hint: {
    id: 'earth_hint',
    mood: 'thinking',
    text: 'Попробуй сбалансировать бак и двигатель — и не забудь наклонить угол старта вбок!',
  },
  earth_fail_arc: {
    id: 'earth_fail_arc',
    mood: 'thinking',
    text: 'Мягкое приводнение на парашюте — датчики целы! Классная проверка: нам не хватило скорости вбок.',
  },
  earth_fail_vertical: {
    id: 'earth_fail_vertical',
    mood: 'curious',
    text: 'Взлетели высоко, но всё равно вернулись! Хорошая гипотеза: для орбиты нужна скорость именно вбок.',
  },
  earth_fail_heavy: {
    id: 'earth_fail_heavy',
    mood: 'amazed',
    text: 'Пыхтит на старте! Оказывается, само топливо тоже тяжёлое — нужен двигатель помощнее.',
  },
  earth_wow_escape: {
    id: 'earth_wow_escape',
    mood: 'amazed',
    text: 'Вот это скорость! Учебный зонд вышел на дорогу к другим планетам и шлёт сигнал. К МКС — чуть меньше тяги!',
  },
  earth_wow_orbit: {
    id: 'earth_wow_orbit',
    mood: 'happy',
    text: 'Есть орбита! Команда МКС из разных стран передаёт привет — твоя проверка им помогла!',
  },

  // moon (physics) — Calm scientific crater simulator
  moon_arrive: {
    id: 'moon_arrive',
    mood: 'curious',
    text: 'Это наша учебная модель Луны! Проверим вакуум с молотком и пером или симулятор древних кратеров?',
  },
  moon_hint: {
    id: 'moon_hint',
    mood: 'thinking',
    text: 'Сравни сброс на Земле и на Луне, а потом запусти маленькую пробу на высокой скорости!',
  },
  moon_feather_earth: {
    id: 'moon_feather_earth',
    mood: 'thinking',
    text: 'На Земле перо отстало — ему мешал воздух. Теперь переключим на Луну и проверим твою догадку!',
  },
  moon_feather_moon: {
    id: 'moon_feather_moon',
    mood: 'amazed',
    text: 'Одновременно! Ты сам доказал: без воздуха даже лёгкое перо падает вместе с молотком!',
  },
  moon_oblique_round: {
    id: 'moon_oblique_round',
    mood: 'curious',
    text: 'Вот это наблюдение! Проба шла наискосок, а кратер всё равно почти круглый — так работает скорость!',
  },
  moon_crater_done: {
    id: 'moon_crater_done',
    mood: 'happy',
    text: 'Модель зафиксировала кратер! А в настоящем вакууме была бы тишина — только сигнал прибора.',
  },

  // sun (deep_space) — Safe hologram frame
  sun_arrive: {
    id: 'sun_arrive',
    mood: 'curious',
    text: 'Держим безопасную дистанцию! Настоящая Земля в порядке — мы крутим только её голограмму-копию.',
  },
  sun_hint: {
    id: 'sun_hint',
    mood: 'thinking',
    text: 'Нажми «3D-Срез», чтобы пустить фотон из ядра, или найди зелёную Зону Жизни на слайдере!',
  },
  sun_too_hot: {
    id: 'sun_too_hot',
    mood: 'thinking',
    text: 'На голограмме стало очень жарко — почти вся вода превратилась в облака пара. Отодвинем копию дальше?',
  },
  sun_too_cold: {
    id: 'sun_too_cold',
    mood: 'thinking',
    text: 'Вдали от звезды теплу трудно долететь — на копии вода застыла в красивый лёд. Вернём её поближе?',
  },
  sun_zone_found: {
    id: 'sun_zone_found',
    mood: 'happy',
    text: 'Уютная Зона Жизни! Как же здорово, что наша настоящая Земля стоит именно на этой тёплой орбите!',
  },
  sun_scale_wow: {
    id: 'sun_scale_wow',
    mood: 'amazed',
    text: 'Больше миллиона Земель внутри! Хорошо, что нам не приходится носить их в кармане.',
  },

  // mars (planets) — Caring rover assistant + power-saving sleep
  mars_arrive: {
    id: 'mars_arrive',
    mood: 'curious',
    text: 'Привет, кратер Езеро! Бережём колёса и панели марсохода-помощника и ищем следы древней воды.',
  },
  mars_hint: {
    id: 'mars_hint',
    mood: 'thinking',
    text: 'Тапни по грунту рядом с блестящим камнем, проверь его лазером или попробуй радар в светлом русле!',
  },
  mars_rock_rust: {
    id: 'mars_rock_rust',
    mood: 'happy',
    text: 'Есть анализ! Рыжий цвет даёт ржавчина — оксид железа. А снаружи на Марсе холодно, около −60 °C!',
  },
  mars_water_found: {
    id: 'mars_water_found',
    mood: 'amazed',
    text: 'Тише, приборы поймали сигнал! Миллиарды лет назад здесь была вода — отличная внимательная разведка!',
  },
  mars_drill_basalt: {
    id: 'mars_drill_basalt',
    mood: 'thinking',
    text: 'Тут твёрдый базальт — бережём бур! Поищем по радару более мягкий грунт в древнем русле.',
  },
  mars_storm_on: {
    id: 'mars_storm_on',
    mood: 'curious',
    text: 'Начался пыльный ветерок! Воздух здесь тонкий — робота не уронит, но пыль прячет солнечный свет.',
  },
  mars_rover_sleep: {
    id: 'mars_rover_sleep',
    mood: 'thinking',
    text: 'Включаю спокойный сберегающий сон, чтобы поберечь батарею! Переключим на ясную погоду для зарядки?',
  },

  // HQ Dad message
  hq_incoming: {
    id: 'hq_incoming',
    mood: 'dad-transmission',
    text: 'Капитан {captainName}, входящее сообщение из Центра управления от папы!',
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
