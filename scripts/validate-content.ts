import fs from 'node:fs';
import path from 'node:path';
import { CELESTIAL_BODIES } from '../src/data/celestial/index.ts';
import { INTEREST_BRANCH_IDS } from '../src/data/branches.ts';
import { ORBI_SCRIPTS } from '../src/data/orbiScripts/index.ts';
import { ORBI_VOICE_FILES } from '../src/data/orbiVoiceManifest.ts';
import { DAD_PROMPTS } from '../src/data/dadPrompts/index.ts';

const FORBIDDEN_PHRASES = [
  'Game Over',
  'GAME OVER',
  'ОГОНЬ!',
  'Капсула с космонавтами',
  'Космический беглец',
  'Штормовой капитан',
  'малыш',
  'умничка',
  'космонавтик',
  'зайка',
  'ты гений',
  'Провал миссии',
];

const errors: string[] = [];
const seenIds = new Set<string>();

function checkId(id: string, context: string) {
  if (!id || !id.trim()) {
    errors.push(`Пустой ID в ${context}`);
    return;
  }
  if (seenIds.has(id)) {
    errors.push(`Дубликат ID "${id}" (${context})`);
  }
  seenIds.add(id);
}

function checkForbidden(text: string, context: string) {
  const lower = text.toLowerCase();
  for (const phrase of FORBIDDEN_PHRASES) {
    if (lower.includes(phrase.toLowerCase())) {
      errors.push(`Запрещённая фраза "${phrase}" в ${context}: "${text}"`);
    }
  }
}

for (const body of CELESTIAL_BODIES) {
  checkId(`body:${body.id}`, 'celestial');

  if (!INTEREST_BRANCH_IDS.includes(body.primaryBranch)) {
    errors.push(`Неизвестная primaryBranch "${body.primaryBranch}" у ${body.id}`);
  }
  if (body.secondaryBranch && !INTEREST_BRANCH_IDS.includes(body.secondaryBranch)) {
    errors.push(`Неизвестная secondaryBranch "${body.secondaryBranch}" у ${body.id}`);
  }

  checkForbidden(body.orbiHook, `${body.id}.orbiHook`);
  checkForbidden(body.discoveryConclusion, `${body.id}.discoveryConclusion`);

  for (const card of body.factCards) {
    checkId(`card:${card.id}`, body.id);
    if (card.text.length > 250) {
      errors.push(
        `Базовая карточка ${card.id} превышает 250 символов (${card.text.length} симв.)`
      );
    }
    checkForbidden(card.title, `${card.id}.title`);
    checkForbidden(card.text, `${card.id}.text`);
  }

  checkId(`deep:${body.deepCard.id}`, body.id);
  if (body.deepCard.text.length > 380) {
    errors.push(
      `Карточка «Хочу глубже!» ${body.deepCard.id} превышает 380 символов (${body.deepCard.text.length} симв.)`
    );
  }
  checkForbidden(body.deepCard.text, `${body.deepCard.id}.text`);

  for (const stamp of body.stamps) {
    checkId(`stamp:${stamp.id}`, body.id);
    checkForbidden(stamp.title, `${stamp.id}.title`);
    checkForbidden(stamp.description, `${stamp.id}.description`);
  }

  for (const layer of body.cutawayLayers) {
    checkId(`layer:${body.id}:${layer.id}`, body.id);
    if (layer.summary.length > 120) {
      errors.push(
        `Описание слоя ${body.id}.${layer.id} превышает 120 символов (${layer.summary.length})`
      );
    }
    checkForbidden(layer.summary, `${body.id}.${layer.id}`);
  }
}

for (const script of Object.values(ORBI_SCRIPTS)) {
  checkForbidden(script.text, `orbiScripts.${script.id}`);
}

for (const prompt of DAD_PROMPTS) {
  checkId(`dadPrompt:${prompt.id}`, 'dadPrompts');
  if (!INTEREST_BRANCH_IDS.includes(prompt.branch)) {
    errors.push(`Неизвестная ветка "${prompt.branch}" у ${prompt.id}`);
  }
  checkForbidden(prompt.title, `dadPrompts.${prompt.id}.title`);
  checkForbidden(prompt.description, `dadPrompts.${prompt.id}.description`);
}

// Verify real NASA/SolarSystemScope WebP textures exist
const REQUIRED_TEXTURES = [
  'earth_day.webp',
  'earth_night.webp',
  'earth_clouds.webp',
  'earth_normal.webp',
  'earth_specular.webp',
  'moon_albedo.webp',
  'moon_bump.webp',
  'mars_albedo.webp',
  'mars_bump.webp',
  'sun_albedo.webp',
  'stars_milky_way.webp',
];
const publicDir = path.join(process.cwd(), 'public');
for (const tex of REQUIRED_TEXTURES) {
  const p = path.join(publicDir, 'textures', tex);
  if (!fs.existsSync(p) || fs.statSync(p).size < 1000) {
    errors.push(`Отсутствует или пустая текстура public/textures/${tex}`);
  }
}

// Verify all 16 cards (12 basic + 4 deep) and all ORBI_VOICE_FILES entries have real MP3s
for (const body of CELESTIAL_BODIES) {
  for (const card of body.factCards) {
    if (!ORBI_VOICE_FILES[card.id]) {
      errors.push(`Нет записи озвучки в ORBI_VOICE_FILES для карточки ${card.id}`);
    }
  }
  if (!ORBI_VOICE_FILES[body.deepCard.id]) {
    errors.push(`Нет записи озвучки в ORBI_VOICE_FILES для карточки ${body.deepCard.id}`);
  }
}
for (const [voiceId, relPath] of Object.entries(ORBI_VOICE_FILES)) {
  if (relPath.startsWith('/')) {
    errors.push(`Путь озвучки ${voiceId} не должен начинаться с "/": ${relPath}`);
  }
  const fullPath = path.join(publicDir, relPath);
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).size < 1500) {
    errors.push(`Отсутствует или повреждён MP3 для ${voiceId}: public/${relPath}`);
  }
}

if (errors.length > 0) {
  console.error('❌ Ошибки валидации контента:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `✅ Контент проверен: ${CELESTIAL_BODIES.length} объектов, ${CELESTIAL_BODIES.reduce((n, b) => n + b.factCards.length, 0)} базовых карточек, ${Object.keys(ORBI_SCRIPTS).length} реплик Орби, ${DAD_PROMPTS.length} идей для папы.`
);
