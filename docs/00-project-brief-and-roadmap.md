# AI-COSMOS («Добронавт») — Мастер-бриф студии и Roadmap

> **Статус проекта:** **Этап 1 (Живой MVP на iPad) — РЕАЛИЗОВАН И ОПУБЛИКОВАН НА GITHUB PAGES ✅**  
> **Живая ссылка PWA:** `https://sebor-coder.github.io/dobronavt/` (`https://github.com/sebor-coder/dobronavt`)  
> **Готовность:** ждёт **первого живого 15-минутного плейтеста с сыном на iPad** (по [`07-qa-and-playtest-protocol.md`](./07-qa-and-playtest-protocol.md)), затем — **Этап 2**  
> **Утверждённое название:** **«Добронавт»**  
> **Утверждённый напарник:** богатырь-дроид **Орби (ORBI-7) — D1 «Космический Витязь»** ([`./art/concept-orbi-d1-cosmic-vityaz.jpg`](./art/concept-orbi-d1-cosmic-vityaz.jpg), строго без оружия)  
> **Формат:** iPad PWA (альбомная ориентация), гибрид 3D + 2D, локальный «Радар интересов»  
> **Автодеплой:** **GitHub Pages (GitHub Actions)** в аккаунте **`sebor-coder`** (плагин GitHub установлен и подключён)  
> **Студийный регламент:** [AGENTS.md](../AGENTS.md) *(загружается автоматически в каждой новой сессии — основной агент всегда работает как Руководитель проекта и сам подключает субагентов)*

---

## 1. Главная идея и 9 нерушимых опор

«Добронавт» — живой, добрый исследовательский мир для 7-летнего мальчика и его папы. Не скучная энциклопедия и не пустая «кликалка», а **космическая экспедиция с интерактивными мини-лабораториями**, где ребёнок открывает науку руками, развивает полезные привычки и сам показывает папе, какие темы космоса его зажигают.

| № | Опора | Зафиксированное решение |
| :--- | :--- | :--- |
| 1 | Аудитория | 7 лет, уверенно читает, но устаёт от длинных текстов |
| 2 | Баланс | **≥ 60% живой интерактив** (69–73% в Этапе 1), ≤ 30–40% короткая теория |
| 3 | Core Loop | Экспедиция → мини-лаборатория → открытие в **Бортовом журнале** → путь глубже |
| 4 | Карта тем | **«От дома в бесконечность»**: Солнечная система → «Гиперпрыжок» в дальний космос |
| 5 | Напарник и тон | **Орби (ORBI-7) — D1 «Космический Витязь»**, на равных (**«Капитан [Имя]»**), ноль сюсюканья, без оружия |
| 6 | Визуальный стиль | **Гибрид 3D + 2D**: объёмный 3D-космос и «Срез» планет + чистый 2D стеклянный кокпит |
| 7 | Звук и озвучка | Web Audio «бип-буп» + тактильные SFX + дозированный TTS MP3 + **послания от папы («ЦУП»)** |
| 8 | Родительский слой | Скрытый **«Центр управления для папы»** (локальный «Радар интересов», без облака) |
| 9 | Доставка | **iPad PWA (landscape)**, Wi-Fi-first (`NetworkFirst`), автодеплой **GitHub Pages** (`sebor-coder`) |

### Единые ветки интересов (сквозные ID)
- `rocketry` — Ракеты и космонавтика (`#38D9F5`)
- `physics` — Физика космоса (`#2EE6A6`)
- `planets` — Планеты и миры (`#FF8266`)
- `deep_space` — Звёзды и дальний космос (`#FFB84D`)

---

## 2. Команда студии (8 специалистов + инженерный скилл)

| Специалист | Skill | Документ | Ключевое содержание |
| :--- | :--- | :--- | :--- |
| Lead Game Designer | [`game-designer`](../.agents/skills/game-designer/SKILL.md) | [01-game-design-document.md](./01-game-design-document.md) | Core loop, прогрессия, Бортовой журнал, 4 мини-лаборатории (69–73% интерактива), математика «Радара интересов» |
| Astronomy & Edutainment Lead | [`astronomy-pedagogue`](../.agents/skills/astronomy-pedagogue/SKILL.md) | [02-pedagogy-and-space-curriculum.md](./02-pedagogy-and-space-curriculum.md) | 3-слойная лестница познания, 10 анти-мифов, учебная карта, 16 выверенных текстов (189–215 знаков), активности для папы |
| Art Director | [`art-director`](../.agents/skills/art-director/SKILL.md) | [03-art-direction-and-visual-bible.md](./03-art-direction-and-visual-bible.md) | Палитра с WCAG AA+, `Rubik` + `Nunito`, 3D-освещение и «Срез», **утверждённый Орби D1**, `apple-touch-icon` |
| iPad UI/UX Designer | [`ipad-ux-designer`](../.agents/skills/ipad-ux-designer/SKILL.md) | [04-ipad-ux-and-interface-spec.md](./04-ipad-ux-and-interface-spec.md) | Landscape-сетки, **Palm-Rest буфер**, магнитный snap-to, ASCII-вайрфреймы, Safari/PWA-жесты, `Parental Gate` |
| Narrative & Audio Designer | [`narrative-audio-designer`](../.agents/skills/narrative-audio-designer/SKILL.md) | [05-narrative-and-audio-design.md](./05-narrative-and-audio-design.md) | Библия Орби, 38 реплик, SFX-матрица, пайплайн TTS MP3 (~2.2–2.4 МБ старт), слот посланий папы («ЦУП») |
| PWA & 3D Technical Architect | [`pwa-3d-architect`](../.agents/skills/pwa-3d-architect/SKILL.md) | [06-technical-architecture.md](./06-technical-architecture.md) | Стек React 19 + R3F + TS, модульное дерево, TS-контракты, WebGL-бюджет iPad, Wi-Fi-first PWA и автодеплой |
| QA & Kid Playtest Lead | [`qa-playtester`](../.agents/skills/qa-playtester/SKILL.md) | [07-qa-and-playtest-protocol.md](./07-qa-and-playtest-protocol.md) | 12 P0-критериев, 36-пунктный чеклист iPad, рубрика 7+, 15-минутный плейтест «Папа + Сын» |
| Child Psychologist & Wellbeing Lead | [`child-psychologist`](../.agents/skills/child-psychologist/SKILL.md) | [08-child-psychology-and-wellbeing.md](./08-child-psychology-and-wellbeing.md) | UNICEF RITEC-8, Growth Mindset, аудит 4 лабораторий, мягкий ритуал выхода «Солнечная подзарядка Орби», 10 пунктов приёмки |
| *(Инженерный скилл)* R3F & WebGL | [`r3f-game-dev-best-practices`](../.agents/skills/r3f-game-dev-best-practices/SKILL.md) | [09-industry-best-practices-research.md](./09-industry-best-practices-research.md) | Выжимка практик PhET, UNICEF RITEC-8, Sesame Workshop / Toca Boca и правила 60 FPS в R3F на iPad |

### Утверждённые визуальные эталоны (`docs/art/`)
- **Орби (ORBI-7) — D1 «Космический Витязь» (утверждён ✅):** [concept-orbi-d1-cosmic-vityaz.jpg](./art/concept-orbi-d1-cosmic-vityaz.jpg)
- **Макет 3D-карты Солнечной системы на iPad:** [concept-solar-map-ipad.jpg](./art/concept-solar-map-ipad.jpg)
- **Макет 3D-лаборатории со «Срезом» планеты:** [concept-planet-lab-ipad.jpg](./art/concept-planet-lab-ipad.jpg)
- *(Архивные невыбранные концепты: `concept-droid.jpg`, `concept-orbi-a/b/c-*.jpg`, `concept-orbi-d2/d3-*.jpg` — оставлены для истории, в разработке не используются.)*

---

## 3. Утверждённый Этап 1 (MVP) — 4 объекта и 4 мини-лаборатории

С учётом защитных правок детского психолога ([08-child-psychology-and-wellbeing.md](./08-child-psychology-and-wellbeing.md)):

| Объект | Ветка | Мини-лаборатория | Защитный фрейм психолога | Доля интерактива |
| :--- | :--- | :--- | :--- | :--- |
| `earth-iss` — Земля и МКС | `rocketry` | **«Запуск на орбиту»** | Беспилотный испытательный дрон «Проба-1», командность МКС, знак «Покоритель скорости» | 72% |
| `moon` — Луна | `physics` | **«Гравитация и Кратеры»** | Научный симулятор кратеров («Запустить пробу»), без агрессии и громких взрывов | 72% |
| `sun` — Солнце | `deep_space` | **«Сердце Звезды и Зона Жизни»** | Явная **безопасная голограмма-симулятор** («Настоящая Земля в порядке!»), спокойные состояния воды | 69% |
| `mars` — Марс | `planets` | **«Марсоход-исследователь»** | Марсоход-помощник и «сберегающий сон» в буре, знак «Хранитель марсохода» | 73% |

---

## 4. Поэтапный Roadmap

```mermaid
flowchart LR
    S0["Этап 0: Препродакшн (ГОТОВО)"] --> S1["Этап 1: MVP на iPad (4 объекта + GitHub Pages)"]
    S1 --> S2["Этап 2: Вся Солнечная система + Радар папы"]
    S2 --> S3["Этап 3: Озвучка, ЦУП и полировка"]
    S3 --> S4["Этап 4+: Гиперпрыжок по Радару"]
```

| Этап | Цель и состав | Критерий готовности (Definition of Done) |
| :--- | :--- | :--- |
| **Этап 0 — Препродакшн** *(ЗАВЕРШЁН ✅)* | 8 специалистов + R3F-скилл, `docs/00`–`09`, стандарты индустрии, утверждён **Орби D1**, подключён GitHub (`sebor-coder`) | Всё утверждено, готово к старту Этапа 1 |
| **Этап 1 — Живой MVP на iPad** *(ГОТОВО ✅)* | Каркас Vite + React 19 + R3F + TS, 3D-карта Солнечной системы, онбординг, **Орби D1** (7 состояний SVG/Framer), 4 мини-лаборатории с правками психолога и PhET-векторами, Бортовой журнал v1, Web Audio «бип-буп» + SFX + эмбиент, ЦУП с локальным Радаром, ритуал «Солнечная подзарядка», **автодеплой GitHub Pages (GitHub Actions)** | Сборка зелёная (`tsc`, `validate:content`, `eslint`, `vite build`), аудиты пройдены; **ожидается живой плейтест «Папа + Сын» на iPad** (`https://sebor-coder.github.io/dobronavt/`) |
| **Этап 2 — Вся Солнечная система + Радар интересов** | Меркурий, Венера, пояс астероидов, Юпитер, Сатурн, Уран, Нептун, «Мой вес и прыжок в космосе», скрытый «Центр управления для папы» с локальным Радаром | Реальный срез Радара интересов (`T ≥ 15`) после нескольких домашних сессий |
| **Этап 3 — Студийный звук, ЦУП и полировка** | Дозированная русская нейроозвучка MP3, полные SFX, «Секретные послания от папы (ЦУП)», финальная иконка `apple-touch-icon`, опция полного офлайна, правки по плейтесту | Тёплый, полированный продукт на iPad, записано ≥ 1 личное послание от папы |
| **Этап 4+ — «Гиперпрыжок» (Дальний космос)** | Чёрная дыра и линзирование, Жизненный цикл звёзд, Конструктор экзопланеты, Расширенный конструктор ракеты — по приоритету реального **Радара интересов** | Приложение растёт вслед за интересом сына |

---

## 5. Итоговый статус утверждения (Этап 0)

- [x] **Название приложения:** `Добронавт`
- [x] **Имя дроида:** `Орби (ORBI-7)`
- [x] **Облик Орби:** **D1 — «Космический Витязь»** (`docs/art/concept-orbi-d1-cosmic-vityaz.jpg`, без оружия)
- [x] **Состав Этапа 1:** 4 объекта (`earth-iss`, `moon`, `sun`, `mars`) + защитные правки психолога + PhET-векторы
- [x] **Хостинг автодеплоя:** GitHub Pages (GitHub Actions), аккаунт **`sebor-coder`** (плагин GitHub подключён)

---

## 6. Hand-Off: План старта Этапа 1 в новой сессии

В новой сессии **Руководитель проекта (Продюсер)** сам собирает профильных субагентов и ведёт Этап 1 четырьмя волнами:

1. **Волна A — Каркас и автодеплой (`pwa-3d-architect`):**
   - Инициализировать Vite + React 19 + TypeScript (strict) + Three.js + `@react-three/fiber` + `@react-three/drei` + Tailwind CSS v4 + Framer Motion + Zustand (`persist`) + `vite-plugin-pwa`.
   - Заложить контент-драйвен структуру (`src/engine/`, `src/data/celestial/`, `src/labs/`, `src/ui/`, `src/audio/`, `src/store/`, `src/types/`), TS-схемы из `docs/06`, Wi-Fi-first PWA-манифест и `base` под GitHub Pages.
   - Создать репозиторий `sebor-coder/dobronavt` (через `gh` / плагин GitHub) и workflow `.github/workflows/deploy-pages.yml` для автопубликации на GitHub Pages.
2. **Волна B — Ядро мира, HUD, Орби D1 и звук (`art-director` / `ipad-ux-designer` / `narrative-audio-designer`):**
   - 3D-карта Солнечной системы (`earth-iss`, `moon`, `sun`, `mars`), процедурные/лёгкие текстуры, 3D-срез «Срез» (без CSG).
   - Ландшафтный стеклянный кокпит iPad (`Palm-Rest` буфер, `safe-area-inset`, защита от `double-tap zoom` и `rubber-band scroll`, friendly-экран `portrait`).
   - Онбординг с настройкой `{captainName}`, многослойный SVG/Framer компонент **Орби D1 «Космический Витязь»** (6 состояний, без оружия) и Web Audio «бип-буп» эмоции + тактильные SFX.
3. **Волна C — 4 мини-лаборатории, Журнал и ритуал выхода (`game-designer` / `astronomy-pedagogue` / `child-psychologist`):**
   - Все 4 интерактивные лаборатории (`earth-iss`, `moon`, `sun`, `mars`) с PhET-векторами/шкалами, магнитным `snap-to`, локализованным juice и **всеми защитными правками из `docs/08`**.
   - Короткие карточки фактов (точные тексты 189–215 знаков из `docs/02`), «Хочу глубже!», Бортовой журнал v1 (штампы + сравнение планет) и опциональный ритуал «Солнечная подзарядка Орби».
4. **Волна D — Проверка и живой деплой на iPad (`qa-playtester` + `child-psychologist`):**
   - Прогнать `tsc --noEmit`, `eslint`, `vite build`, аудит по `r3f-game-dev-best-practices` (ноль `setState`/аллокаций в `useFrame`, `delta`, `.dispose()`).
   - Сверить 12 P0-критериев (`docs/07`) и 10 пунктов психолога (`docs/08`).
   - Выложить живую HTTPS-ссылку GitHub Pages и передать папе инструкцию «На экран „Домой“» для первого 15-минутного плейтеста с сыном.
