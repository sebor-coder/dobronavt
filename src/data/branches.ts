import type { InterestBranch } from '@/types';

export interface BranchMeta {
  id: InterestBranch;
  name: string;
  shortName: string;
  description: string;
  colorHex: string;
  glowHex: string;
  badgeBg: string;
  onColorHex: string;
}

export const INTEREST_BRANCH_IDS: readonly InterestBranch[] = [
  'rocketry',
  'physics',
  'planets',
  'deep_space',
] as const;

export const BRANCH_META: Record<InterestBranch, BranchMeta> = {
  rocketry: {
    id: 'rocketry',
    name: 'Ракеты и космонавтика',
    shortName: 'Ракеты',
    description: 'Запуски, орбиты, космические станции и полёты беспилотных зондов.',
    colorHex: '#38D9F5',
    glowHex: '#80EBFF',
    badgeBg: 'rgba(56, 217, 245, 0.16)',
    onColorHex: '#0B1524',
  },
  physics: {
    id: 'physics',
    name: 'Физика космоса',
    shortName: 'Физика',
    description: 'Гравитация, вакуум, кратеры, скорость и законы движения.',
    colorHex: '#2EE6A6',
    glowHex: '#7CF2C9',
    badgeBg: 'rgba(46, 230, 166, 0.16)',
    onColorHex: '#0B1E1A',
  },
  planets: {
    id: 'planets',
    name: 'Планеты и миры',
    shortName: 'Планеты',
    description: 'Поверхность, погода, вулканы, марсоходы и поиск следов воды.',
    colorHex: '#FF8266',
    glowHex: '#FFB09E',
    badgeBg: 'rgba(255, 130, 102, 0.16)',
    onColorHex: '#1E0D0B',
  },
  deep_space: {
    id: 'deep_space',
    name: 'Звёзды и дальний космос',
    shortName: 'Звёзды',
    description: 'Энергия звёзд, масштабы космоса, свет и уютная зона жизни.',
    colorHex: '#FFB84D',
    glowHex: '#FFD78A',
    badgeBg: 'rgba(255, 184, 77, 0.16)',
    onColorHex: '#131926',
  },
};
