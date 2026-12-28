import type { DadPromptSpec } from '@/types';

export const DAD_PROMPTS: DadPromptSpec[] = [
  {
    id: 'dad_rocketry_balloon',
    branch: 'rocketry',
    bodyId: 'earth-iss',
    title: 'Реактивная ракета на шарике',
    description:
      'Надуйте воздушный шарик, прикрепите скотчем трубочку и пустите по натянутой нитке. Спросите: почему он летит вперёд, хотя воздух вырывается назад?',
    category: 'experiment',
  },
  {
    id: 'dad_rocketry_stages',
    branch: 'rocketry',
    bodyId: 'earth-iss',
    title: 'Опыт «Сбрось лишний вес»',
    description:
      'Пусть сын пробежит отрезок с двумя бутылками воды, а на «точке ступени» оставит их и добежит налегке — живое объяснение ступеней ракеты.',
    category: 'experiment',
  },
  {
    id: 'dad_rocketry_iss',
    branch: 'rocketry',
    bodyId: 'earth-iss',
    title: 'Наблюдаем МКС в вечернем небе',
    description:
      'В первые 1–2 часа после заката найдите ровно плывущую яркую «звёздочку» без мигания. Узнать время пролёта над вашим городом удобно на сайте NASA Spot The Station!',
    category: 'observe',
  },
  {
    id: 'dad_physics_craters',
    branch: 'physics',
    bodyId: 'moon',
    title: 'Кратерная фабрика на кухне',
    description:
      'Насыпьте в поднос слой муки (3–4 см) и присыпьте какао через сито. Сбрасывайте камешки прямо и наискосок — посмотрите на форму кратера и светлые лучи!',
    category: 'experiment',
  },
  {
    id: 'dad_physics_waltz',
    branch: 'physics',
    bodyId: 'moon',
    title: 'Танец «Земля и Луна» с лампой',
    description:
      'Лампа — Солнце, папа — Земля, сын — Луна. Обойдите папу, всё время глядя в глаза: когда сын спиной к лампе, спина освещена — значит, там тоже день!',
    category: 'experiment',
  },
  {
    id: 'dad_physics_jump',
    branch: 'physics',
    bodyId: 'moon',
    title: 'Прыжок «дома и на Луне»',
    description:
      'Отметьте высоту обычного прыжка сына на стене и отмерьте рулеткой примерно в 6 раз выше. Поговорите, почему в тяжёлом скафандре так высоко не прыгают.',
    category: 'discuss',
  },
  {
    id: 'dad_deep_sundial',
    branch: 'deep_space',
    bodyId: 'sun',
    title: 'Домашние солнечные часы',
    description:
      'Поставьте бутылку с водой на балконе или во дворе и каждый час обводите кончик тени мелом. Вечером спросите: гуляло Солнце или крутилась Земля?',
    safetyNote:
      'Никогда не смотрите на Солнце напрямую глазами, в очки или бинокль без сертифицированного солнечного фильтра.',
    category: 'observe',
  },
  {
    id: 'dad_deep_habitable',
    branch: 'deep_space',
    bodyId: 'sun',
    title: '«Зона жизни» у настольной лампы',
    description:
      'Подержите ладонь в 5 см, 25 см и метре от тёплой лампы (не касаясь!). Где воде было бы слишком жарко, где холодно, а где как раз уютно?',
    safetyNote: 'Не прикасайтесь к горячей лампочке — держите ладонь на безопасном расстоянии.',
    category: 'experiment',
  },
  {
    id: 'dad_deep_pinhole',
    branch: 'deep_space',
    bodyId: 'sun',
    title: 'Безопасный портрет Солнца',
    description:
      'Проколите отверстие в картоне и спроецируйте свет на второй белый лист в тени: получится аккуратный круглый портрет Солнца без взгляда на небо!',
    safetyNote: 'Смотрите только на бумажный лист-экран, никогда не через отверстие на Солнце.',
    category: 'experiment',
  },
  {
    id: 'dad_planets_rover',
    branch: 'planets',
    bodyId: 'mars',
    title: 'Экзамен для марсохода в коридоре',
    description:
      'Папа — марсоход, сын — ЦУП на Земле. Задайте сразу 5 команд между подушками без подсказок по ходу. Кстати, у Perseverance вместо солнечных панелей работает ядерная батарейка (РИТЭГ), поэтому пыльные бури ему не страшны!',
    category: 'experiment',
  },
  {
    id: 'dad_planets_rust',
    branch: 'planets',
    bodyId: 'mars',
    title: 'Почему Марс рыжий?',
    description:
      'Найдите на прогулке предмет со следами ржавчины и сравните с цветом Марса на iPad. Такая же пыль оксида железа покрывает целую планету!',
    category: 'observe',
  },
  {
    id: 'dad_planets_evening',
    branch: 'planets',
    bodyId: 'mars',
    title: 'Вечерний поиск красной точки',
    description:
      'Когда Марс виден на небе, найдите его спокойный рыжеватый блеск (почти не мерцает в отличие от звёзд) и обсудите, сколько минут летел до нас этот свет.',
    category: 'observe',
  },
];
