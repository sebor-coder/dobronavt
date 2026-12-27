# Техническая архитектура — «Добронавт» (AI-COSMOS)

**Проект:** AI-COSMOS (`Добронавт`)  
**Версия документа:** 1.0 (Этап 1 — MVP + готовность к Этапам 2–4+)  
**Автор:** PWA & 3D Technical Architect виртуальной студии «Добронавт»  
**Целевая платформа:** iPad PWA (альбомная ориентация `landscape`, iPadOS Safari 17+)  
**Связанные документы:** [`01-game-design-document.md`](./01-game-design-document.md), [`02-pedagogy-and-space-curriculum.md`](./02-pedagogy-and-space-curriculum.md), [`03-art-direction-and-visual-bible.md`](./03-art-direction-and-visual-bible.md), [`04-ipad-ux-and-interface-spec.md`](./04-ipad-ux-and-interface-spec.md), [`05-narrative-and-audio-design.md`](./05-narrative-and-audio-design.md), [`07-qa-and-playtest-protocol.md`](./07-qa-and-playtest-protocol.md)

---

## 0. Архитектурные принципы

1. **Контент-драйвен «конструктор»:** новые небесные тела (Сатурн, Юпитер, Чёрная дыра) и мини-лаборатории добавляются декларативно отдельным модулем — **без правок ядра карты, HUD, Бортового журнала и Радара интересов**.
2. **Единые ID во всей системе:** ветки `rocketry | physics | planets | deep_space` и объекты `earth-iss | moon | sun | mars` строго типизированы в `src/types/` и синхронизированы с GDD и учебной программой.
3. **Запас прочности под базовый iPad:** проектируем WebGL-бюджет под условный iPad 9/10-го поколения (A13/A14, 3–4 ГБ ОЗУ) с агрессивными ограничениями Safari по видеопамяти.
4. **Красота из коробки (zero-asset fallback):** каждая планета умеет рисоваться процедурными `CanvasTexture`-фоллбэками — приложение запускается и выглядит цельно, даже пока внешние текстуры и аудиофайлы ещё готовятся.
5. **100% локальность и приватность:** ноль внешней телеметрии, рекламы, CDN-шрифтов и облачных баз. Весь прогресс и «Радар интересов» живут только на iPad.
6. **Wi-Fi-first доставка:** на этапе активной разработки свежие правки прилетают на iPad мгновенно через `NetworkFirst` и `autoUpdate`, с готовым архитектурным переключателем на полный офлайн-режим на Этапе 3+.

---

## 1. Утверждённый стек, версии и отказ от лишнего

### 1.1. Целевой стек (совместимая матрица под React 19)

| Слой | Пакет | Рекомендуемая версия | Зачем нужен в «Добронавте» |
| :--- | :--- | :--- | :--- |
| Сборка и dev-сервер | `vite` + `@vitejs/plugin-react` | `^6.3` / `^4.4` *(совместимо и с Vite 7)* | Мгновенный HMR, удобный запуск по Wi-Fi (`vite --host`), чистый code-splitting лабораторий |
| UI-фреймворк | `react` + `react-dom` | `^19.1` | Стабильная база, строгий TypeScript, нативная поддержка `lazy`/`Suspense` |
| Язык | `typescript` | `^5.8` | Режим `strict: true` защищает контракт контента, ID веток и схем стора |
| 3D-ядро | `three` + `@types/three` | `^0.175` | Прямой контроль над WebGL, геометрией срезов, процедурными текстурами и `dispose()` |
| React-обёртка над 3D | `@react-three/fiber` | `^9.1` *(строго v9+ для React 19)* | Декларативные 3D-сцены, единый render loop (`useFrame`), чистая связка с React-состоянием |
| 3D-хэлперы | `@react-three/drei` | `^10.0` *(строго v10+ для R3F v9)* | `OrbitControls`, `Html` (точечно), `PerformanceMonitor`, `Line`, `Instances` |
| Стилизация | `tailwindcss` + `@tailwindcss/vite` | `^4.1` | Быстрая вёрстка тактильного HUD корабля, CSS-first токены темы (`@theme`), нулевой рантайм CSS-in-JS |
| 2D-анимации | `framer-motion` | `^12.0` | Пружинные штампы в Бортовом журнале, переходы карточек фактов, эмоции 2D-дроида Орби, поддержка `MotionConfig reducedMotion="user"` |
| Состояние и persist | `zustand` | `^5.0` | Лёгкий (~1.2 кБ), типобезопасный стор с встроенным `persist` и миграциями; подписки без лишних перерисовок `<Canvas>` |
| Звук | Нативный **Web Audio API** (+ `HTMLAudioElement` для MP3/OGG) | Встроен в браузер | Нулевой вес бандла, минимальная задержка на тап-SFX, синтез «бип-буп» Орби, плавный космический эмбиент |
| PWA и кэш | `vite-plugin-pwa` | `^1.3` | Генерация `manifest.webmanifest`, Workbox Service Worker, `NetworkFirst` и `autoUpdate` |
| Линтинг | `eslint` (flat config) | `^9.x` | Контроль хуков React, правил R3F и чистоты TypeScript |

> **Важно про peer dependencies:** пара **React 19 ↔ `@react-three/fiber` v9 ↔ `@react-three/drei` v10** обязательна. Использование R3F v8 с React 19 приводит к ошибкам согласователя (reconciler). Вся настройка Tailwind v4 выполняется прямо в `src/index.css` через `@import "tailwindcss";` и `@theme { ... }` (файл `tailwind.config.js` не требуется).

### 1.2. Что осознанно НЕ берём (и почему)

| От чего отказываемся | Причина отказа | Чем заменяем |
| :--- | :--- | :--- |
| Тяжёлые физические движки (`@react-three/rapier`, `cannon-es`, `ammo.js`) | WASM-бинарник +1–2 МБ, дополнительная нагрузка на CPU/ОЗУ iPad и сложность дебага — ради задач, которые отлично считаются школьной физикой | Лёгкий модуль `src/engine/sim/` с честной 2D/3D-математикой: численное интегрирование орбиты (Velocity Verlet / RK4), баллистика и аналитические формулы кратеров/прыжка (~3 кБ кода!) |
| Тяжёлый post-processing (`@react-three/postprocessing`, `EffectComposer`, SSAO, DOF) | Сильно режет FPS и съедает видеопамять на iPad Safari (дополнительные float/half-float render targets) | Встроенный ACES Filmic tone mapping + мягкие Fresnel-ореолы на простом `ShaderMaterial` и аддитивные спрайты |
| Runtime CSG (`three-bvh-csg` и т. п.) | Долгое вычисление булевых разрезов на CPU и всплески памяти при каждом открытии «Среза» | Сегмент сферы (`phiLength = 1.5π`) + концентрические сферы + плоские крышки-сечения (подробно в разделе 4.2) |
| Redux Toolkit / MobX | Избыточный бойлерплейт для локального single-device приложения | Zustand v5 (`persist` + селекторы) |
| `howler.js` и тяжёлые аудио-фреймворки | Дублируют возможности нативного Web Audio API, который в iPadOS Safari 17+ полностью зрелый | Компактный модуль `src/audio/AudioEngine.ts` (~150–200 строк) |
| Облачная аналитика, реклама, внешние CDN-шрифты (`Google Fonts`, `GA`, `Sentry`, `Firebase`) | Прямо противоречат опоре продукта №8 (приватность ребёнка) и мешают стабильной работе в слабом Wi-Fi / офлайне | Строго локальный `InterestRadar` в `localStorage` + локальные `.woff2` шрифты в `public/fonts/` |

---

## 2. Модульная контент-драйвен архитектура

### 2.1. Схема взаимодействия слоёв

```mermaid
flowchart TB
    subgraph Data["Контент и реестры (Декларативный слой)"]
        Types["src/types/\nЕдиные TS-контракты"]
        Bodies["src/data/celestial/\nСпецификации объектов"]
        DadPrompts["src/data/dadPrompts/\nКарточки для папы"]
        LabReg["src/labs/registry.ts\nЛенивый реестр лабораторий"]
    end

    subgraph State["Локальное состояние"]
        Store["src/store/\nZustand persist + RadarEngine"]
        IDB["IndexedDB\n(только Blob-аудио ЦУП)"]
    end

    subgraph Runtime["Рантайм-слои"]
        Engine["src/engine/\nЕдиный Canvas, карта, PlanetRenderer, CutawaySphere"]
        Labs["src/labs/<id>/\nИзолированные мини-лаборатории"]
        UI["src/ui/\nHUD, Журнал, Орби 2D, Центр папы"]
        Audio["src/audio/\nWeb Audio API + TTS + ЦУП"]
    end

    Types --> Bodies
    Types --> LabReg
    Types --> Store
    Bodies --> Engine
    Bodies --> UI
    LabReg --> Labs
    DadPrompts --> UI
    Store <--> UI
    Store <--> Labs
    Store <--> Engine
    IDB <--> Audio
    Audio <--> UI
    Audio <--> Labs
```

**Ключевое правило зависимостей:**
- `src/engine/` знает **только** про `CelestialBodySpec` и `MiniLabModule`, но никогда не содержит `if (bodyId === 'mars')`.
- `src/ui/` читает списки объектов, карточек, штампов и подсказок исключительно из `src/data/` и `src/store/`.
- `src/labs/<id>/` грузится лениво через `React.lazy` — ребёнок на карте космоса не качает код всех лабораторий сразу.

### 2.2. Дерево каталогов проекта

```text
ai-cosmos/
├── public/
│   ├── audio/
│   │   ├── ambient/              # Лёгкие зацикленные эмбиенты (OGG/MP3)
│   │   ├── voice/orbi/           # Нейроозвучка реплик и карточек Орби
│   │   └── dad-messages/         # Опциональные предустановленные послания ЦУП
│   ├── fonts/                    # Локальные .woff2 с кириллицей (без Google Fonts CDN)
│   ├── icons/                    # PWA-иконки (192, 512, maskable, apple-touch-icon-180)
│   ├── textures/                 # Оптимизированные ≤1024px WebP / KTX2 текстуры
│   │   ├── earth/
│   │   ├── moon/
│   │   ├── sun/
│   │   └── mars/
│   ├── _headers                  # Заголовки кэширования и CSP для Cloudflare Pages
│   └── robots.txt
├── src/
│   ├── main.tsx                  # Точка входа, SW-регистрация, ErrorBoundary
│   ├── App.tsx                   # Единый WebGL <Canvas> + слой 2D HUD + MotionConfig
│   ├── index.css                 # Tailwind v4 (@import "tailwindcss"; @theme tokens)
│   ├── types/
│   │   ├── index.ts              # Реэкспорт всех контрактов
│   │   ├── celestial.ts          # InterestBranch, CelestialBodySpec, CutawayLayerSpec
│   │   ├── lab.ts                # MiniLabModule, MiniLabProps
│   │   ├── logbook.ts            # LogbookEntry, CaptainProfile, StampSpec
│   │   ├── radar.ts              # InterestRadarState, RadarEventPayload, Snapshot
│   │   ├── settings.ts           # ParentSettings, PwaCacheMode
│   │   └── dad.ts                # DadMessageSpec, DadPromptSpec
│   ├── data/
│   │   ├── celestial/
│   │   │   ├── index.ts          # Единый реестр CELESTIAL_BODIES (Этап 1+)
│   │   │   ├── earth-iss.ts
│   │   │   ├── moon.ts
│   │   │   ├── sun.ts
│   │   │   └── mars.ts
│   │   ├── branches.ts           # Метаданные 4 веток (названия, цвета, иконки)
│   │   ├── dadPrompts/           # Карточки «Что обсудить и посмотреть с папой»
│   │   └── orbiScripts/          # Короткие реплики-зацепки и реакции по ID
│   ├── engine/
│   │   ├── SpaceCanvas.tsx       # Единственный <Canvas> на всё приложение
│   │   ├── WebGLContextGuard.tsx # Обработка webglcontextlost / restored
│   │   ├── PerfAdapter.tsx       # PerformanceMonitor + автоподстройка dpr
│   │   ├── SolarMapScene.tsx     # Карта орбит, выбор объекта, переход к лаборатории
│   │   ├── PlanetRenderer.tsx    # Универсальный рендер объекта + атмосферы/колец
│   │   ├── CutawaySphere.tsx     # 3D-срез без CSG (сегмент + слои + крышки)
│   │   ├── Starfield.tsx         # Лёгкий instanced/Points-космос
│   │   ├── textures/
│   │   │   ├── textureLoader.ts  # Цепочка fallback: KTX2 → WebP → Procedural
│   │   │   └── procedural.ts     # Генераторы CanvasTexture (земля, кратеры, плазма, Марс)
│   │   ├── sim/                  # Лёгкая чистая математика без тяжёлых движков
│   │   │   ├── orbitSim.ts       # Баллистика / орбита для Earth-ISS
│   │   │   ├── craterSim.ts      # Параметры и геометрия кратеров Луны
│   │   │   └── compareMath.ts    # Масштабы, прыжки, температура для стенда
│   │   └── disposeUtils.ts       # Безопасный dispose() геометрий/материалов/текстур
│   ├── labs/
│   │   ├── registry.ts           # Реестр MINI_LABS (lazy imports)
│   │   ├── earth-iss/            # «Запуск на орбиту» (3D + HUD-панель)
│   │   ├── moon/                 # «Гравитация и Кратеры»
│   │   ├── sun/                  # «Сердце Звезды и Зона Жизни»
│   │   └── mars/                 # «Марсоход-исследователь»
│   ├── audio/
│   │   ├── AudioEngine.ts        # Web Audio API контекст, каналы (sfx/ambient/voice)
│   │   ├── sfxSynth.ts           # Процедурные клики, печать штампа, «бип-буп» Орби
│   │   ├── voicePlayer.ts        # Кэширование/проигрывание коротких MP3/OGG реплик
│   │   └── dadMessageStore.ts    # Лёгкий нативный IndexedDB-модуль для аудио-Blob ЦУП
│   ├── store/
│   │   ├── useAppStore.ts        # Главный Zustand v5 persist стор + миграции
│   │   ├── radarEngine.ts        # Чистые функции начисления очков, анти-спама и анализа
│   │   ├── safeStorage.ts        # Безопасная обёртка над localStorage (квоты, ошибки)
│   │   └── backup.ts             # Экспорт/импорт JSON + валидация схемы
│   ├── ui/
│   │   ├── components/           # Крупные тактильные кнопки (≥48–56pt), слайдеры, карточки
│   │   ├── hud/                  # Верхняя полоса, кнопка «Срез», виджет Орби, кнопка ЦУП
│   │   ├── logbook/              # Бортовой журнал (4 вкладки + «Сравнение планет»)
│   │   ├── parent/               # Parental Gate + Центр управления для папы + Радар SVG
│   │   └── overlays/             # Карточка факта, «Хочу глубже!», анимация штампа, привал
│   └── utils/
│       └── textTemplate.ts       # Подстановка {captainName} и {droidName}
├── scripts/
│   └── validate-content.ts       # Автопроверка лимитов ≤250 / ≤380 и единства ID
├── .github/workflows/ci.yml      # Автоматические проверки на push / PR
├── vercel.json                   # Конфигурация заголовков и rewrites для Vercel
├── vite.config.ts                # Плагины React, Tailwind v4, vite-plugin-pwa
└── tsconfig.json                 # strict: true
```

### 2.3. Как добавить новый объект (Сатурн или Чёрную дыру) одним модулем

Ни `SolarMapScene.tsx`, ни `HUD`, ни `LogbookView`, ни `InterestRadar` **не меняются вообще**. Весь процесс занимает 3 шага:

1. **Создать спецификацию объекта:** `src/data/celestial/saturn.ts` (или `black-hole.ts`) по контракту `CelestialBodySpec` — описать орбиту (или `mapZone: 'deep_space'` для этапа «Гиперпрыжок»), радиус, слои среза, кольца/линзу (`ringSpec` / `specialEffect`), 3 базовые карточки (`≤250` символов), 1 карточку «Хочу глубже!» (`≤380`), штамп и ссылки на аудио.
2. **Создать папку мини-лаборатории:** `src/labs/saturn/index.tsx` (или `src/labs/black-hole/index.tsx`), реализующую `MiniLabModule`. Внутри используются стандартные хуки (`useLabActions`, `useOrbi`, `useAudio`) для начисления событий в Радар и выдачи штампа.
3. **Зарегистрировать в двух однострочных списках:** добавить импорт в `src/data/celestial/index.ts` и ленивую запись в `src/labs/registry.ts` (плюс при желании добавить подсказки для папы в `src/data/dadPrompts/`).

```ts
// Пример доказательства расширяемости: src/labs/registry.ts
export const MINI_LABS: Record<string, MiniLabModule> = {
  'earth-iss': { /* ... */ },
  'moon':      { /* ... */ },
  'sun':       { /* ... */ },
  'mars':      { /* ... */ },
  // Этап 2 — одна новая строка, ядро карты и HUD не трогаем:
  'saturn': {
    id: 'saturn-rings',
    bodyId: 'saturn',
    branch: 'physics',
    title: 'Кольца и плотность',
    has3DCutaway: true,
    loadScene: () => import('./saturn/SaturnLabScene'),
    loadHud:   () => import('./saturn/SaturnLabHud'),
    recordKeys: ['ringIceCount', 'oceanFloatTested'],
  },
  // Этап 4+ («Гиперпрыжок») — тоже одна новая строка:
  'black-hole': {
    id: 'black-hole-lensing',
    bodyId: 'black-hole',
    branch: 'deep_space',
    title: 'Гравитационная линза',
    has3DCutaway: false,
    loadScene: () => import('./black-hole/BlackHoleLabScene'),
    loadHud:   () => import('./black-hole/BlackHoleLabHud'),
    recordKeys: ['safeOrbitsSent', 'lensAnglesTested'],
  },
};
```

> **Особенность для Чёрной дыры:** поскольку визуальные эффекты задаются декларативным полем `visual.preset` (`'terrestrial' | 'rocky' | 'star' | 'gas_giant' | 'ringed_giant' | 'black_hole'`), рендерер карты `PlanetRenderer` подключает соответствующий лёгкий шейдер (например, простой 2D-UV/Fresnel-шейдер гравитационной линзы и аккреционного диска без post-processing), а все UI-экраны работают автоматически.

---

## 3. Ключевые TypeScript-интерфейсы

Все контракты живут в `src/types/` и строго согласованы с `01-game-design-document.md` и `02-pedagogy-and-space-curriculum.md`.

```ts
// src/types/celestial.ts

/** 4 единые ветки интересов во всём приложении, контенте и Радаре */
export type InterestBranch = 'rocketry' | 'physics' | 'planets' | 'deep_space';

/** Этап дорожной карты (позволяет держать тизеры будущих миров в одном реестре) */
export type RoadmapStage = 1 | 2 | 3 | 4;

/** Карта, на которой отображается объект */
export type MapZone = 'solar_system' | 'deep_space';

/** Пресет 3D-рендера в PlanetRenderer (расширяемый для Этапов 2 и 4+) */
export type BodyVisualPreset =
  | 'terrestrial'
  | 'rocky'
  | 'star'
  | 'gas_giant'
  | 'ringed_giant'
  | 'black_hole'
  | 'exoplanet';

/** Пресет процедурного CanvasTexture-фоллбэка */
export type ProceduralTextureId =
  | 'earth'
  | 'moon'
  | 'sun'
  | 'mars'
  | 'saturn'
  | 'generic_rock'
  | 'generic_gas';

export interface OrbitSpec {
  /** Условный радиус орбиты на 3D-карте (не реальный масштаб, а читаемая композиция) */
  mapRadius: number;
  /** Наклон плоскости орбиты, градусы */
  inclinationDeg: number;
  /** Стартовый угол на карте, градусы */
  initialAngleDeg: number;
  /** Медленная скорость движения на карте, рад/сек */
  angularSpeed: number;
  /** Отображать ли пунктирное кольцо орбиты */
  showOrbitLine: boolean;
}

export interface RingVisualSpec {
  innerRadiusRatio: number; // кратно радиусу планеты
  outerRadiusRatio: number;
  tiltDeg: number;
  tintHex: string;
  opacity: number;
  textureUrl?: string;
}

export interface BodyVisualSpec {
  preset: BodyVisualPreset;
  /** Визуальный радиус на карте космоса (в единицах Three.js) */
  mapScale: number;
  /** Визуальный радиус внутри режима осмотра / среза */
  inspectRadius: number;
  axialTiltDeg: number;
  rotationSpeed: number;
  primaryColorHex: string;
  atmosphereColorHex?: string;
  atmosphereIntensity?: number;
  /** Необязательные внешние текстуры (≤1024px) с цепочкой fallback */
  textures: {
    albedoKtx2?: string;
    albedoWebp?: string;
    cloudsWebp?: string;
    normalWebp?: string;
    proceduralFallback: ProceduralTextureId;
  };
  rings?: RingVisualSpec;
  /** Показывать ли орбитальную станцию (например, МКС у Земли) */
  orbitingPropId?: 'iss' | 'moon-marker';
}

export interface CutawayLayerSpec {
  id: string;
  name: string;
  /** Относительный внешний радиус слоя от 0 до 1 */
  outerRatio: number;
  /** Относительный внутренний радиус слоя от 0 до 1 */
  innerRatio: number;
  colorHex: string;
  emissiveHex?: string;
  /** Короткое пояснение при тапе по слою (1 предложение, ≤120 символов) */
  summary: string;
  /** Примерная температура / давление для живого индикатора (строка с «около» / «≈») */
  metricLabel?: string;
  /** Доп. эффект (например, путь фотона внутри Солнца) */
  highlightEffect?: 'solid' | 'molten' | 'plasma_pulse' | 'ice';
}

export interface FactCardSpec {
  /** Например: 'earth-iss_f1' */
  id: string;
  title: string;
  /** Строго ≤ 250 символов (проверяется в scripts/validate-content.ts) */
  text: string;
  /** Необязательный новый термин (максимум 1 на карточку по педагогике) */
  termTag?: string;
  iconKey: string;
  voiceAudioUrl?: string;
}

export interface DeepCardSpec {
  /** Например: 'earth-iss_deep' */
  id: string;
  title: string;
  /** Строго ≤ 380 символов (опциональный слой «Хочу глубже!») */
  text: string;
  /** Открытый вопрос-исследование без теста */
  questionPrompt: string;
  voiceAudioUrl?: string;
}

export interface StampSpec {
  id: string;
  title: string;
  description: string;
  iconKey: string;
  /** Основной штамп лаборатории (1 шт.) или доп. исследовательский знак (2 шт.) */
  kind: 'core' | 'bonus';
}

export interface BodyAudioSpec {
  ambientLoopUrl?: string;
  orbiIntroKey: string;
  orbiIntroUrl?: string;
  discoveryConclusionUrl?: string;
}

/** Данные для мини-игры «Сравнение планет» в Бортовом журнале */
export interface CompareStatsSpec {
  /** Диаметр относительно Земли (Земля = 1, Луна ≈ 0.27, Солнце ≈ 109) */
  diameterEarthRatio: number;
  /** Высота прыжка относительно Земли (Земля = 1, Луна ≈ 6, Марс ≈ 2.6; null — нет поверхности) */
  jumpHeightEarthRatio: number | null;
  /** Притяжение на поверхности относительно Земли (Солнце ≈ 28) */
  gravityEarthRatio: number;
  /** Средняя температура, °C (строка для честного приближения) */
  temperatureLabel: string;
  /** Длительность суток (понятная строка) */
  dayLengthLabel: string;
  /** Состояние погоды/поверхности для иконки термометра */
  climateIcon: 'frozen' | 'comfort' | 'cold_dust' | 'plasma';
  /** Шутливое честное пояснение, если прыгать нельзя (например, для Солнца) */
  noJumpNote?: string;
}

export interface CelestialBodySpec {
  /** Единый стабильный ID: 'earth-iss' | 'moon' | 'sun' | 'mars' | ... */
  id: string;
  name: string;
  subtitle: string;
  stage: RoadmapStage;
  mapZone: MapZone;
  /** Ведущая ветка интересов */
  primaryBranch: InterestBranch;
  /** Необязательная вторичная ветка (лёгкий бонус +1 за опыт, как physics у earth-iss) */
  secondaryBranch?: InterestBranch;
  /** Ссылка на модуль в MINI_LABS */
  labId: string;
  /** Открыт сразу (в MVP все 4 объекта открыты сразу) */
  unlockedByDefault: boolean;
  /** Тизер для будущих миров без активной лаборатории */
  isTeaser?: boolean;
  orbit: OrbitSpec;
  visual: BodyVisualSpec;
  cutawayLayers: CutawayLayerSpec[];
  /** Короткая фраза-зацепка от Орби (поддерживает {captainName}) */
  orbiHook: string;
  /** Короткий вывод после опыта («Что ты только что открыл?») */
  discoveryConclusion: string;
  /** Ровно 3 базовые карточки фактов для Этапа 1 */
  factCards: FactCardSpec[];
  /** 1 опциональная карточка «Хочу глубже!» */
  deepCard: DeepCardSpec;
  /** 1 основной штамп + 2 доп. знака */
  stamps: StampSpec[];
  /** Список ID сценариев «А что если…» для дедупликации очков Радара */
  whatIfScenarioIds: string[];
  audio: BodyAudioSpec;
  compareStats: CompareStatsSpec;
}
```

```ts
// src/types/lab.ts
import type { ComponentType } from 'react';
import type { CelestialBodySpec, InterestBranch } from './celestial';
import type { RadarEventInput } from './radar';

export interface MiniLabRuntimeApi {
  body: CelestialBodySpec;
  captainName: string;
  droidName: string;
  reducedMotion: boolean;
  /** Вызвать короткую эмоциональную реакцию Орби */
  sayOrbi: (text: string, mood?: 'happy' | 'curious' | 'wow' | 'hint', audioUrl?: string) => void;
  /** Отправить событие в локальный Радар (с автоматическим анти-спамом) */
  trackRadar: (event: Omit<RadarEventInput, 'bodyId' | 'branch'>) => void;
  /** Выдать основной штамп или дополнительную нашивку */
  awardStamp: (stampId: string) => void;
  /** Открыть карточку факта (автоматически попадает в Бортовой журнал) */
  unlockFactCard: (cardId: string) => void;
  /** Сохранить личный рекорд опыта (не затирает лучший результат) */
  updateRecord: (recordKey: string, value: number | string, mode?: 'max' | 'min' | 'set') => void;
  /** Воспроизвести тактильный SFX по ID */
  playSfx: (sfxId: string) => void;
}

export interface MiniLabSceneProps {
  api: MiniLabRuntimeApi;
  /** Общее локальное состояние между 3D-сценой и 2D-HUD внутри одной лаборатории */
  labState: Record<string, unknown>;
  patchLabState: (partial: Record<string, unknown>) => void;
}

export interface MiniLabHudProps extends MiniLabSceneProps {
  onExitToMap: () => void;
  onToggleCutaway: () => void;
  isCutawayOpen: boolean;
}

/** Контракт декларативной регистрации мини-лаборатории */
export interface MiniLabModule {
  id: string;
  bodyId: string;
  branch: InterestBranch;
  title: string;
  has3DCutaway: boolean;
  loadScene: () => Promise<{ default: ComponentType<MiniLabSceneProps> }>;
  loadHud: () => Promise<{ default: ComponentType<MiniLabHudProps> }>;
  /** Начальное состояние HUD/сцены при входе в лабораторию */
  initialState?: Record<string, unknown>;
  /** Ключи личных рекордов для отображения в Бортовом журнале */
  recordKeys: string[];
}
```

```ts
// src/types/logbook.ts
export type DroidNameOption = 'Орби' | 'Пикс' | 'Люми';

export interface CaptainProfile {
  /** Имя Капитана (не зашивается жёстко в код) */
  captainName: string;
  /** Выбранное имя бортового дроида */
  droidName: DroidNameOption;
  /** Когда создан профиль (ISO-дата) */
  createdAt: string;
  /** Пройден ли стартовый мягкий вход */
  onboardingSeen: boolean;
  /** Выбранный статус по числу собранных основных штампов */
  rankTitle: 'Капитан' | 'Старший Капитан';
}

export interface LogbookEntry {
  bodyId: string;
  firstVisitedAt: string;
  lastVisitedAt: string;
  visitCount: number;
  /** Полученные ID штампов (core + bonus) */
  earnedStampIds: string[];
  /** Открытые базовые карточки фактов */
  unlockedFactCardIds: string[];
  /** Открыта ли карточка «Хочу глубже!» */
  deepCardOpened: boolean;
  /** Изученные ID слоёв 3D-среза */
  inspectedLayerIds: string[];
  /** Открытые сценарии «А что если…» */
  discoveredWhatIfIds: string[];
  /** Личные рекорды (например: maxCraterKm, scannedRocksCount, bestOrbitErrorPct) */
  records: Record<string, number | string>;
}
```

```ts
// src/types/radar.ts
import type { InterestBranch } from './celestial';

/** Коды событий строго соответствуют таблице 6.3.А в GDD */
export type RadarEventType =
  | 'object_open'
  | 'cutaway_layer_tap'
  | 'lab_experiment_run'
  | 'what_if_discovery'
  | 'lab_core_stamp'
  | 'fact_card_read'
  | 'deep_card_read'
  | 'journal_compare_use'
  | 'voluntary_revisit'
  | 'dad_prompt_like';

export type BranchScores = Record<InterestBranch, number>;

export interface RadarSessionRecord {
  sessionId: string;
  startedAt: string;
  scores: BranchScores;
}

export interface RadarEventInput {
  type: RadarEventType;
  bodyId: string;
  branch: InterestBranch;
  secondaryBranch?: InterestBranch;
  /** Ключ уникальности: ID слоя, сценария, карточки или хэш параметров опыта */
  dedupeKey?: string;
  /** Для карточек фактов (≥4 сек) и «Хочу глубже!» (≥5 сек) */
  dwellMs?: number;
}

/** Строго локальное состояние Радара интересов в localStorage */
export interface InterestRadarState {
  /** Накопленные очки за всё время */
  allTime: BranchScores;
  /** Скользящее окно последних 7 игровых сессий (используется для recent) */
  recentSessions: RadarSessionRecord[];
  /** Предвычисленная сумма последних 7 сессий (0.6 * recent + 0.4 * allTime) */
  recent: BranchScores;
  /** Уровень погружения 0..100 по каждой ветке (ориентир fullLabTarget = 40 очков) */
  depthScore: BranchScores;
  /** Идентификаторы уже засчитанных одноразовых событий (анти-спам) */
  seenEvents: Record<string, true>;
  /** Счётчик однотипных запусков внутри текущего визита (первые 5 = +3, далее = +1) */
  visitExperimentCounts: Record<string, number>;
  /** Метка времени (epoch ms) последнего зачёта по типу для кулдаунов (10с / 15с) */
  lastEventAtByKey: Record<string, number>;
  /** Осознанные отметки папы: «Сын потом сам спросил про это вживую!» (+10) */
  dadConfirmedSparks: Array<{
    id: string;
    branch: InterestBranch;
    note?: string;
    confirmedAt: string;
  }>;
}

/** Вычисляемый снимок для отрисовки паутинки и подсказок в Центре папы */
export interface InterestRadarSnapshot {
  status: 'insufficient_data' | 'ready';
  weightedScores: BranchScores;
  /** Доли в % (ровно 100 в сумме при status === 'ready'; 25/25/25/25 при мало данных) */
  sharePct: BranchScores;
  depthScore: BranchScores;
  totalWeighted: number;
  sparkBranch: InterestBranch | null;
  isBalancedExplorer: boolean;
  unexploredBranches: InterestBranch[];
  summaryText: string;
}
```

```ts
// src/types/settings.ts
export type PwaCacheMode = 'wifi_first' | 'offline_full';

export interface AudioChannelSettings {
  masterMuted: boolean;
  sfxVolume: number;     // 0..1
  ambientVolume: number; // 0..1
  voiceVolume: number;   // 0..1
  /** Режим «Только текст (без голоса)» */
  textOnlyMode: boolean;
}

export interface ParentSettings {
  /** Мягкий сигнал Орби «пора на привал» (не закрывает игру насильно) */
  gentleBreakMinutes: null | 15 | 20;
  audio: AudioChannelSettings;
  /** Стратегия кэширования (включается на Этапе 3+ без переписывания ядра) */
  pwaCacheMode: PwaCacheMode;
  /** Ручное ограничение анимаций в дополнение к системному prefers-reduced-motion */
  reducedMotionOverride: 'system' | 'on' | 'off';
  /** Экономичный режим графики (dpr=1) для старых iPad */
  lowPowerGraphics: boolean;
  /** Показывать ли счётчик/статус гиперпрыжка */
  showHyperjumpProgress: boolean;
  /** Версия схемы настроек для миграции */
  parentalGateVersion: number;
}
```

```ts
// src/types/dad.ts
export interface DadMessageSpec {
  id: string;
  /** Привязка к объекту Этапа 1+ либо общий приветственный слот ЦУП */
  targetBodyId: string | 'welcome' | 'general';
  title: string;
  recordedAt: string;
  durationSec: number;
  /**
   * Хранение аудио разделено:
   * - bundled_file: статический MP3/OGG из public/audio/dad-messages/
   * - indexeddb_blob: запись папы через микрофон на iPad (живёт в IndexedDB, не забивает localStorage!)
   */
  sourceType: 'bundled_file' | 'indexeddb_blob';
  /** URL для bundled_file или ключ записи в IndexedDB */
  storageKey: string;
  transcript?: string;
  listenedAt?: string;
}

export interface DadPromptSpec {
  id: string;
  branch: 'rocketry' | 'physics' | 'planets' | 'deep_space';
  bodyId?: string;
  title: string;
  description: string;
  safetyNote?: string;
  category: 'experiment' | 'observe' | 'discuss' | 'media_format';
}
```

### 3.1. Базовая модель весов и анти-спама в `radarEngine.ts`

Таблица весов и правил строго отражает раздел 6.3 GDD:
- Порог достаточности данных: `MIN_RADAR_TOTAL = 15`.
- Формула окна внимания: `W[b] = 0.6 * recent[b] + 0.4 * allTime[b]` (при `≤ 7` сессий `recent === allTime`).
- Индекс глубины: `depthScore[b] = Math.min(100, Math.round((allTime[b] / 40) * 100))`.
- Анти-спам:
  - `lab_experiment_run`: кулдаун `10 000 ms`, первые 5 уникальных запусков за визит дают `+3`, с 6-го — `+1`; повтор с идентичными параметрами не засчитывается.
  - `fact_card_read`: засчитывается только если `dwellMs >= 4000`, 1 раз за карточку за сессию (`+2`).
  - `deep_card_read`: засчитывается при `dwellMs >= 5000`, 1 раз `+7`, перечитывание `+3`.
  - `journal_compare_use`: кулдаун `15 000 ms` (`+2`).
  - Выравнивание округления `sharePct`: погрешность `±1%` компенсируется на самой крупной ветке, чтобы сумма всегда равнялась ровно `100%`.

---

## 4. 3D-рендер и бюджет производительности iPad Safari WebGL

### 4.1. Жёсткий бюджет производительности (ориентир — базовый iPad 9/10 gen)

Safari на iPad жёстко ограничивает память WebGL-вкладки и число активных WebGL-контекстов. Поэтому приняты следующие лимиты:

| Параметр | Карта космоса | Активная лаборатория | Примечание |
| :--- | :---: | :---: | :--- |
| Целевой FPS | **60 fps** (допустимо ≥30 на пиках) | **60 fps** (допустимо ≥30) | Прогрессивное снижение `dpr` через `PerformanceMonitor` |
| WebGL-контекстов `<Canvas>` | **Строго 1** | **Тот же 1 `<Canvas>`** | В iPad Safari запрещено плодить несколько canvas-окон (в Журнале «Сравнение планет» работает лёгкий 2D SVG/Canvas или переиспользование портала) |
| Pixel Ratio (`dpr`) | `dpr={[1, 2]}` | `dpr={[1, 2]}` | При `lowPowerGraphics` или падении FPS опускается до `1` |
| Треугольников в кадре | `≤ 45 000` | `≤ 75 000` | Сфера планеты: `48×32` сегментов (~3k трис); срез: ~12–18k трис |
| Draw calls | `≤ 25` | `≤ 40` | Звёзды, кратерная пыль, пояс астероидов и «бусинки-Земли» — только `InstancedMesh` / `Points` |
| Текстуры | `≤ 1024×512` (equirectangular) / `≤ 512px` для спутников | `≤ 1024×1024` | KTX2 (Basis Universal) / WebP + обязательный процедурный `CanvasTexture`-фоллбэк |
| Ориентир VRAM сцены | `≤ 40 МБ` | `≤ 60 МБ` | Минимизирует риск вылета `webglcontextlost` на iPad |
| Частицы в кадре | `≤ 600` (звёздное поле) | `≤ 800–1200` (пыль, выброс кратера, выхлоп) | Никаких полноэкранных полупрозрачных слоёв с тяжёлым overdraw |
| Динамические тени (`shadowMap`) | **Выкл (0)** | **Выкл или 1 `1024×1024`** | Только в лаборатории Марса (мягкий след/тень ровера), на остальных — аналитическое освещение и контактные тени-кружки |
| Post-processing (`EffectComposer`) | **Запрещён по умолчанию** | **Запрещён по умолчанию** | Свечение атмосферы и короны Солнца — лёгкие Fresnel-шейдеры и аддитивный спрайт |

#### Цепочка загрузки текстур (никогда не остаёмся с «чёрным шаром»)
```text
1. Попробовать KTX2 (если есть файл и поддерживается WebGL-расширение)
   ↓ при ошибке / отсутствии
2. Попробовать WebP / JPEG (≤1024px)
   ↓ при ошибке / отсутствии / офлайне без кэша
3. Сгенерировать процедурную CanvasTexture (512×256) по seed объекта — мгновенно, без сети!
```
Процедурный генератор (`src/engine/textures/procedural.ts`) создаёт узнаваемые карты Земли (океаны, материки, полюса, облака), Луны (кратеры, моря), Солнца (гранулы плазмы) и Марса (ржавая пыль, каньоны, полярные шапки) с помощью детерминированного FBM-шума.

### 4.2. Архитектура 3D-среза («Срез») планет и Солнца — без runtime CSG

Никаких дорогих булевых операций (CSG) в браузере! Используется классический быстрый и красивый способ из **3 лёгких слоёв геометрии**:

1. **Внешняя оболочка (3/4 сферы):** `SphereGeometry(R, 48, 32, Math.PI * 0.5, Math.PI * 1.5)` — мгновенно открывает вырез в `90°` спереди-справа без дыр.
2. **Концентрические внутренние сферы:** для каждого слоя `CutawayLayerSpec` рисуется либо полная внутренняя сфера (для самого ядра `innerRatio === 0`), либо оболочка с `phiLength = 1.5π` (для мантии/конвективной зоны).
3. **Две плоские грани разреза (сечения):** два `CircleGeometry(R, 32, -Math.PI/2, Math.PI)` (полукруги), ориентированные по краям выреза и закрашенные чётким **радиальным `CanvasTexture`** (либо `RingGeometry`-кольцами, по одному на слой!). Каждый кольцевой сегмент имеет свой `userData = { layerId }` для мгновенного точного raycast по тапу пальцем.

```text
          ╭───────╮
       ╭──┘ Корa  └──╮
     ╭─┘  ╭───────╮  │
     │    │Мантия │  │   ← Внешняя оболочка: 270° (phiLength = 1.5π)
     │    │ ╭───╮ │──┤   ← 2 плоские крышки-полукруга с отдельным RingGeometry на слой
     │    │ │Ядр│ │  │   ← Центральное ядро: полная сфера (легче и объёмнее!)
     ╰────┴─┴───┴─┴──╯
```

**Плавная анимация раскрытия:**
- Вырезанный 90°-клин (отдельная лёгкая меш-группа) плавно «выдвигается» чуть в сторону по диагонали и затухает по прозрачности (≈ 450 мс) при включении «Среза», а при закрытии возвращается обратно. В обычном режиме клин и внутренние сферы скрыты (`visible = false`), поэтому не тратят draw calls!
- Тап по любому слою подсвечивает его лёгким повышением `emissiveIntensity`, слегка выдвигает табличку с 1 строкой (`summary` + `metricLabel`) и шлёт `cutaway_layer_tap` в Радар.
- **Слои по объектам Этапа 1:**
  - `earth-iss` (4 слоя): Кора · Мантия · Внешнее жидкое ядро · Внутреннее твёрдое ядро.
  - `moon` (3 слоя): Кора · Мантия · Небольшое железное ядро.
  - `sun` (5 слоёв): Корона · Фотосфера · Конвективная зона · Лучистая зона · Термоядерное ядро *(+ анимированная точка-фотон, бегущая из ядра наружу)*.
  - `mars` (3 слоя): Кора · Мантия · Железо-никелевое ядро.

### 4.3. Особые требования для 4 мини-лабораторий Этапа 1

- **`earth-iss` («Запуск на орбиту»):** траектория считается в `orbitSim.ts` чистым JS (фиксированный шаг, без Rapier). При переключении `1× / 2×` ускоряется только множитель игрового времени внутри лаборатории.
- **`moon` («Гравитация и Кратеры»):** деформация до 6 кратеров на одном участке реализуется через лёгкое смещение вершин `PlaneGeometry` / `SphereGeometry` на CPU (сетка `64×64` — пересчёт < 1 мс!) или вершинный шейдер с uniform-массивом до 6 центров/радиусов кратеров (0 пересозданий геометрии!).
- **`sun` («Сердце Звезды и Зона Жизни»):** «109 Земель поперёк» и «1 300 000 Земель внутрь» (визуализация до ~300–500 стилизованных шариков + анимированный счётчик) рисуются **одним `InstancedMesh`**, чтобы был ровно 1 draw call.
- **`mars` («Марсоход-исследователь»):** поверхность кратера Езеро — лёгкая карта высот; следы от колёс — простая `CanvasTexture`-маска (рисуем в offscreen `<canvas>` и выставляем `needsUpdate = true` только при движении); пылевая буря — `Points` (~400 частиц) + туман `fogExp2`.

### 4.4. Память, контекст WebGL и `prefers-reduced-motion`

1. **Строгий `dispose()`:** каждая загружаемая лаборатория при размонтировании вызывает утилиту `disposeObject3D(group)` (проходит `geometry.dispose()`, `material.dispose()`, и `texture.dispose()` для не-кэшированных текстур). Общие процедурные текстуры планет живут в кэше с простым подсчётом ссылок (ref-count) или фиксированным потолком (≤ 8 карт).
2. **Защита от `webglcontextlost`:** компонент `WebGLContextGuard` слушает события `webglcontextlost` и `webglcontextrestored` на DOM-элементе `gl.domElement`. При потере контекста:
   - Вызывается `event.preventDefault()`, чтобы Safari разрешил восстановление.
   - Поверх сцены показывается спокойный 2D-оверлей с Орби: *«Перезагружаем голопроектор, Капитан! Прогресс сохранён»*.
   - При `webglcontextrestored` сцены переинициализируются автоматически; если через 4 сек восстановления нет — показывается большая кнопка «Перезапустить 3D-экран».
3. **Разблокировка Web Audio на iPadOS Safari:** `AudioContext` создаётся в `suspended` и гарантированно переводится в `running` по первому `pointerdown` (и повторно проверяется после `visibilitychange`, если планшет уходил в сон).
4. **Доступность (`prefers-reduced-motion`):** корневой `<MotionConfig reducedMotion={...}>` + общий флаг `useReducedMotion()` (учитывает системную настройку iPad и `ParentSettings.reducedMotionOverride`). При активном режиме отключаются тряска камеры на пуске ракеты, яркие вспышки и скоростные линии «Гиперпрыжка» (заменяются мягким затуханием).
5. **Остановка лишнего рендера:** при открытом Центре папы или свёрнутой вкладке (`document.hidden`) тяжёлые анимации и частицы приостанавливаются (`frameloop="demand"` или пауза внутри `useFrame`).

---

## 5. PWA и Wi-Fi-first стратегия кэширования

### 5.1. Манифест и iPadOS Safari требования

В `index.html` обязательно прописываем мета-теги iPadOS (без них Apple Home Screen часто игнорирует часть полей манифеста):

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="Добронавт" />
<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon-180.png" />
<meta name="theme-color" content="#0B1026" />
```

Параметры `manifest.webmanifest` (генерируется `vite-plugin-pwa`):
- `name`: `'Добронавт'`
- `short_name`: `'Добронавт'`
- `lang`: `'ru'`
- `display`: `'standalone'`
- `orientation`: `'landscape'`
- `background_color`: `'#0B1026'`
- `theme_color`: `'#0B1026'`
- `start_url`: `'/'`, `scope`: `'/'`
- `icons`: `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` (`purpose: 'maskable'`)

> **Важно про ориентацию на iPad:** iPadOS Safari не всегда жёстко блокирует поворот окна по `orientation: 'landscape'`. Если планшет повернули вертикально, UX-слой показывает аккуратную просьбу Орби «Поверни экран горизонтально, так удобнее управлять кораблём!» (без потери состояния сцены).

### 5.2. Конфигурация `vite.config.ts` (Wi-Fi-first vs будущий Offline-full)

Единая переменная окружения `VITE_PWA_MODE` (`'wifi-first'` по умолчанию на Этапах 1–2, `'offline-full'` на Этапе 3+):

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const isOfflineFull = process.env.VITE_PWA_MODE === 'offline-full';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/*.png', 'fonts/*.woff2'],
      manifest: {
        name: 'Добронавт',
        short_name: 'Добронавт',
        lang: 'ru',
        display: 'standalone',
        orientation: 'landscape',
        background_color: '#0B1026',
        theme_color: '#0B1026',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        // В режиме wifi-first не прекэшируем тяжёлые текстуры/аудио — правки прилетают сразу!
        globPatterns: isOfflineFull
          ? ['**/*.{js,css,html,ico,png,svg,webp,woff2,ktx2,mp3,ogg}']
          : ['**/*.{js,css,html,woff2,svg}'],
        maximumFileSizeToCacheInBytes: isOfflineFull ? 8 * 1024 * 1024 : 3 * 1024 * 1024,
        runtimeCaching: [
          // 1. HTML / навигация — всегда сначала сеть (свежая версия по Wi-Fi)
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'dobronavt-pages',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 10 },
            },
          },
          // 2. Текстуры (WebP/KTX2/PNG)
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/textures/'),
            handler: isOfflineFull ? 'CacheFirst' : 'NetworkFirst',
            options: {
              cacheName: 'dobronavt-textures',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 3600 },
            },
          },
          // 3. Озвучка и эмбиент
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/audio/'),
            handler: isOfflineFull ? 'CacheFirst' : 'NetworkFirst',
            options: {
              cacheName: 'dobronavt-audio',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 120, maxAgeSeconds: 30 * 24 * 3600 },
              rangeRequests: true, // важно для корректного воспроизведения MP3/OGG на iPad Safari!
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true, // доступ с iPad в домашней Wi-Fi-сети
    port: 5173,
  },
});
```

### 5.3. Мягкое автообновление без срыва игры

- Service Worker регистрируется с `registerType: 'autoUpdate'`, но **перезагрузка страницы при смене версии выполняется только на экране карты** (либо по кнопке «Обновить корабль» в Центре папы), а не посреди полёта ракеты.
- Дополнительно раз в 30 минут (при `visibilitychange` → возврат на iPad) вызывается `registration.update()`, чтобы iPad сразу подхватывал свежий деплой.
- При запуске в режиме `offline_full` (Этап 3+) вызывается `navigator.storage?.persist?.()`, чтобы снизить риск очистки кэша браузером Safari. В Центре папы появляется отдельная кнопка «Подготовить полёт без Wi-Fi» (предзагрузка `/textures/` и `/audio/` в Cache API с индикатором МБ).

---

## 6. Хранилище, резервное копирование и приватность

### 6.1. Двухуровневое локальное хранилище

| Что хранится | Где хранится | Почему именно так |
| :--- | :--- | :--- |
| Профиль Капитана, Бортовой журнал, личные рекорды, `InterestRadarState`, `ParentSettings`, метаданные `DadMessageSpec` | `localStorage` (ключ `dobronavt:state:v1`, Zustand v5 `persist`) | Очень компактно (~10–50 кБ), синхронный доступ на старте, просто экспортируется в JSON |
| Аудио-записи (Blob MP3/M4A/WebM), сделанные папой прямо с микрофона iPad для ЦУП | `IndexedDB` (база `dobronavt-dad-audio`, store `messages`) | `localStorage` на iPad Safari ограничен ~5 МБ; аудио-записи в `IndexedDB` не ломают квоту и не тормозят гидратацию стора |

### 6.2. Версионирование и безопасные миграции Zustand

```ts
// Концепт миграции в src/store/useAppStore.ts
export const CURRENT_STORE_VERSION = 1;

export interface PersistedRootState {
  profile: CaptainProfile;
  logbook: Record<string, LogbookEntry>;
  interestRadar: InterestRadarState;
  settings: ParentSettings;
  dadMessages: DadMessageSpec[];
}

// persist config:
// {
//   name: 'dobronavt:state:v1',
//   version: CURRENT_STORE_VERSION,
//   storage: createJSONStorage(() => safeLocalStorage), // ловит QuotaExceededError и private mode
//   partialize: (s) => ({
//     profile: s.profile,
//     logbook: s.logbook,
//     interestRadar: s.interestRadar,
//     settings: s.settings,
//     dadMessages: s.dadMessages,
//   }),
//   migrate: (persisted: unknown, version: number): PersistedRootState => {
//     const next = (persisted ?? createInitialState()) as Partial<PersistedRootState>;
//     if (version < 1) {
//       // Пример будущей миграции: дозаполняем новые поля без потери штампов и Радара!
//     }
//     return deepMergeDefaults(createInitialState(), next);
//   },
// }
```

### 6.3. Экспорт и импорт прогресса (JSON) в Центре папы

Чтобы переезд на новый iPad или случайная очистка Safari не стерли достижения сына:
- **Экспорт:** кнопка «Скачать копию журнала (JSON)» формирует файл `dobronavt-backup-YYYY-MM-DD.json`:
  ```json
  {
    "app": "ai-cosmos-dobronavt",
    "schemaVersion": 1,
    "exportedAt": "2026-12-27T10:00:00.000Z",
    "data": { "profile": {}, "logbook": {}, "interestRadar": {}, "settings": {}, "dadMessages": [] }
  }
  ```
  *(Метаданные голосовых сообщений сохраняются; опционально в будущем — экспорт отдельных аудио-файлов, чтобы JSON всегда оставался лёгким.)*
- **Импорт:** загрузка через `<input type="file" accept="application/json">` → строгая проверка `app === 'ai-cosmos-dobronavt'`, валидация обязательных ключей и `schemaVersion` → показ короткого превью (*«Капитан [Имя], штампов: N, сессий: M»*) → применение только после явного подтверждения папой (кнопка «Восстановить» / «Отмена»). При битом файле текущие данные **не затираются**.

### 6.4. Железные гарантии приватности

- **0** сторонних трекеров, пикселей, SDK аналитики и рекламы.
- **0** запросов к внешним доменам в рантайме (включая шрифты — бандлим кириллические `.woff2` локально в `public/fonts/`).
- Рекомендуемый заголовок `Content-Security-Policy` (в `public/_headers` и `vercel.json`):
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'self';
  ```
  *(Примечание: `blob:` нужен только для локальных аудио-записей `DadMessageSpec` из IndexedDB и скачивания JSON-бэкапа.)*
- **Очистка данных:** в Центре папы есть кнопка «Сбросить прогресс» с двойным подтверждением (очищает `localStorage` и, по выбору, `IndexedDB` с голосовыми сообщениями).

---

## 7. Локальная разработка, проверки и автодеплой

### 7.1. Тестирование на iPad в домашней Wi-Fi-сети

1. Запустите dev-сервер на ПК:
   ```bash
   npm run dev -- --host
   ```
   *(В `package.json`: `"dev": "vite --host"`.)*
2. Терминал выведет локальный адрес, например `http://192.168.1.42:5173/`.
3. Откройте этот адрес в Safari на iPad (компьютер и iPad должны быть в одной домашней Wi-Fi-сети). Правки кода видны мгновенно!

> **Полезный нюанс про микрофон и PWA на iPad:** на незащищённом `http://192.168.x.x` iPadOS Safari ограничивает установку Service Worker и запись голоса через `MediaRecorder` (для кнопки записи посланий ЦУП). Для реального теста PWA и микрофона используйте HTTPS preview-ссылку от Cloudflare Pages / Vercel — она появляется автоматически при каждом пуше в GitHub (либо временно подключайте `@vitejs/plugin-basic-ssl` только в локальном dev-режиме).

### 7.2. Базовая схема проверок качества (скрипты и CI)

Рекомендуемые скрипты в `package.json`:

```json
{
  "scripts": {
    "dev": "vite --host",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "validate:content": "tsx scripts/validate-content.ts"
  }
}
```

Что проверяет `scripts/validate-content.ts` (защищает педагогику и единые ID автоматически):
- Каждая базовая карточка факта `factCards[].text.length <= 250`.
- Каждая карточка «Хочу глубже!» `deepCard.text.length <= 380`.
- Все `primaryBranch` и `secondaryBranch` входят в `['rocketry', 'physics', 'planets', 'deep_space']`.
- Уникальность всех `id` объектов, карточек, штампов и сценариев «а что если…».
- Для каждого не-тизерного объекта существует запись в `MINI_LABS`.

Минимальный workflow `.github/workflows/ci.yml`:

```yaml
name: CI
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run validate:content
      - run: npm run build
```

### 7.3. Автодеплой — Ветка А: GitHub → Cloudflare Pages (рекомендуемый вариант)

1. Создайте репозиторий на GitHub (например, `ai-cosmos`) и отправьте код в ветку `main`.
2. Зайдите в панель **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Выберите репозиторий `ai-cosmos`.
4. Задайте настройки сборки:
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable: `NODE_VERSION = 22`, `VITE_PWA_MODE = wifi-first` *(позже сменится на `offline-full`)*
5. Добавьте в `public/_headers` правила кэша (чтобы `sw.js`, `manifest.webmanifest` и `index.html` всегда обновлялись мгновенно по Wi-Fi) и CSP:
   ```text
   /*
     X-Content-Type-Options: nosniff
     Referrer-Policy: no-referrer
     Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'self';
   /index.html
     Cache-Control: no-cache
   /sw.js
     Cache-Control: no-cache
   /manifest.webmanifest
     Cache-Control: no-cache
   /assets/*
     Cache-Control: public, max-age=31536000, immutable
   ```
6. Нажмите **Save and Deploy** — получите постоянный HTTPS-адрес `https://<project>.pages.dev`, добавьте его на iPad («Поделиться» → «На экран „Домой“»). Каждый последующий `git push` в `main` публикуется автоматически, а PR получают отдельные preview-ссылки!

### 7.4. Автодеплой — Ветка Б: GitHub → Vercel (альтернатива за 6 шагов)

1. Отправьте проект в GitHub (ветка `main`).
2. Зайдите на **vercel.com → Add New → Project** и импортируйте репозиторий.
3. Проверьте параметры (Vercel распознает Vite автоматически):
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Добавьте Environment Variable: `VITE_PWA_MODE = wifi-first`.
5. Положите в корень `vercel.json`:
   ```json
   {
     "rewrites": [{ "source": "/((?!assets|textures|audio|fonts|icons|sw.js|manifest.webmanifest).*)", "destination": "/index.html" }],
     "headers": [
       { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
       { "source": "/manifest.webmanifest", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
       { "source": "/index.html", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
       { "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
       {
         "source": "/(.*)",
         "headers": [
           { "key": "X-Content-Type-Options", "value": "nosniff" },
           { "key": "Referrer-Policy", "value": "no-referrer" }
         ]
       }
     ]
   }
   ```
6. Нажмите **Deploy** — получите `https://<project>.vercel.app`, откройте на iPad и добавьте на экран «Домой». Любой `git push` в `main` автоматически обновляет приложение!

---

## 8. Чеклист архитектурной самопроверки

- [x] Утверждён стек React 19 + R3F v9 + Drei v10 + Tailwind v4 + Framer Motion v12 + Zustand v5 + Web Audio API + `vite-plugin-pwa`, явно исключены тяжёлые физические движки, runtime CSG и post-processing.
- [x] **Тест расширяемости:** Сатурн и Чёрная дыра добавляются новым файлом спецификации + папкой лаборатории + регистрацией в двух реестрах, без правок ядра карты, HUD, Журнала и Радара.
- [x] Все TS-интерфейсы (`InterestBranch`, `CelestialBodySpec`, `MiniLabModule`, `LogbookEntry`, `CaptainProfile`, `InterestRadarState`, `ParentSettings`, `DadMessageSpec`) строго согласованы с GDD и учебной программой.
- [x] Учтены реальные ограничения iPad Safari WebGL: 1 `<Canvas>`, `dpr={[1, 2]}`, `≤1024px` текстуры с процедурными `CanvasTexture`-фоллбэками, `dispose()`, `webglcontextlost`, `prefers-reduced-motion`, `IndexedDB` для голосовых Blob папы (не переполняем `localStorage`).
- [x] Настроен Wi-Fi-first PWA (`NetworkFirst` + `autoUpdate`) с готовым флагом `VITE_PWA_MODE` для переключения на полный офлайн на Этапе 3+.
- [x] Приватность 100%: 0 трекеров, локальные шрифты, строгий CSP, резервное копирование в JSON.
- [x] Описаны `vite --host`, CI-проверки (включая автовалидацию лимитов карточек `≤250`/`≤380`) и обе ветки автодеплоя (Cloudflare Pages и Vercel).
