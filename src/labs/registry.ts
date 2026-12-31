import type { MiniLabModule } from '@/types/lab';
import { BLACK_HOLE_LAB_INITIAL_STATE } from './black-hole/types';
import { EXOPLANET_LAB_INITIAL_STATE } from './exoplanet/types';
import { GALAXY_LAB_INITIAL_STATE } from './galaxy/types';
import { JUPITER_LAB_INITIAL_STATE } from './jupiter/types';
import { MARS_LAB_INITIAL_STATE } from './mars/types';
import { MERCURY_LAB_INITIAL_STATE } from './mercury/types';
import { NEBULA_LAB_INITIAL_STATE } from './nebula/types';
import { NEPTUNE_LAB_INITIAL_STATE } from './neptune/types';
import { SATURN_LAB_INITIAL_STATE } from './saturn/types';
import { SUN_LAB_INITIAL_STATE } from './sun/types';
import { URANUS_LAB_INITIAL_STATE } from './uranus/types';
import { VENUS_LAB_INITIAL_STATE } from './venus/types';

export const MINI_LABS: Record<string, MiniLabModule> = {
  'earth-iss': {
    id: 'earth-iss',
    bodyId: 'earth-iss',
    branch: 'rocketry',
    title: 'Запуск на орбиту',
    has3DCutaway: true,
    loadScene: () => import('./earth-iss/EarthIssLabScene'),
    loadHud: () => import('./earth-iss/EarthIssLabHud'),
    recordKeys: ['maxAltitudeKm', 'maxSpeedKms'],
  },
  moon: {
    id: 'moon',
    bodyId: 'moon',
    branch: 'physics',
    title: 'Гравитация и кратеры',
    has3DCutaway: true,
    loadScene: () => import('./moon/MoonLabScene'),
    loadHud: () => import('./moon/MoonLabHud'),
    recordKeys: ['maxCraterKm', 'cratersCount'],
  },
  sun: {
    id: 'sun',
    bodyId: 'sun',
    branch: 'deep_space',
    title: 'Сердце звезды и зона жизни',
    has3DCutaway: true,
    loadScene: () => import('./sun/SunLabScene'),
    loadHud: () => import('./sun/SunLabHud'),
    initialState: { ...SUN_LAB_INITIAL_STATE },
    recordKeys: ['habitableZoneFound'],
  },
  mars: {
    id: 'mars',
    bodyId: 'mars',
    branch: 'planets',
    title: 'Марсоход-исследователь',
    has3DCutaway: true,
    loadScene: () => import('./mars/MarsLabScene'),
    loadHud: () => import('./mars/MarsLabHud'),
    initialState: { ...MARS_LAB_INITIAL_STATE },
    recordKeys: ['scannedRocksCount', 'iceFound'],
  },
  mercury: {
    id: 'mercury',
    bodyId: 'mercury',
    branch: 'planets',
    title: 'День и ночь',
    has3DCutaway: true,
    loadScene: () => import('./mercury/MercuryLabScene'),
    loadHud: () => import('./mercury/MercuryLabHud'),
    initialState: { ...MERCURY_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  venus: {
    id: 'venus',
    bodyId: 'venus',
    branch: 'planets',
    title: 'Облака Венеры',
    has3DCutaway: true,
    loadScene: () => import('./venus/VenusLabScene'),
    loadHud: () => import('./venus/VenusLabHud'),
    initialState: { ...VENUS_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  jupiter: {
    id: 'jupiter',
    bodyId: 'jupiter',
    branch: 'planets',
    title: 'Шторм и щит',
    has3DCutaway: true,
    loadScene: () => import('./jupiter/JupiterLabScene'),
    loadHud: () => import('./jupiter/JupiterLabHud'),
    initialState: { ...JUPITER_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  saturn: {
    id: 'saturn',
    bodyId: 'saturn',
    branch: 'planets',
    title: 'Кольца и океан',
    has3DCutaway: true,
    loadScene: () => import('./saturn/SaturnLabScene'),
    loadHud: () => import('./saturn/SaturnLabHud'),
    initialState: { ...SATURN_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  uranus: {
    id: 'uranus',
    bodyId: 'uranus',
    branch: 'planets',
    title: 'Ось Урана',
    has3DCutaway: true,
    loadScene: () => import('./uranus/UranusLabScene'),
    loadHud: () => import('./uranus/UranusLabHud'),
    initialState: { ...URANUS_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  neptune: {
    id: 'neptune',
    bodyId: 'neptune',
    branch: 'planets',
    title: 'Ветры и алмазы',
    has3DCutaway: true,
    loadScene: () => import('./neptune/NeptuneLabScene'),
    loadHud: () => import('./neptune/NeptuneLabHud'),
    initialState: { ...NEPTUNE_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  'black-hole': {
    id: 'black-hole',
    bodyId: 'black-hole',
    branch: 'deep_space',
    title: 'Лучи света',
    has3DCutaway: true,
    loadScene: () => import('./black-hole/BlackHoleLabScene'),
    loadHud: () => import('./black-hole/BlackHoleLabHud'),
    initialState: { ...BLACK_HOLE_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  nebula: {
    id: 'nebula',
    bodyId: 'nebula',
    branch: 'deep_space',
    title: 'Рождение звезды',
    has3DCutaway: true,
    loadScene: () => import('./nebula/NebulaLabScene'),
    loadHud: () => import('./nebula/NebulaLabHud'),
    initialState: { ...NEBULA_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  exoplanet: {
    id: 'exoplanet',
    bodyId: 'exoplanet',
    branch: 'planets',
    title: 'Создать планету',
    has3DCutaway: true,
    loadScene: () => import('./exoplanet/ExoplanetLabScene'),
    loadHud: () => import('./exoplanet/ExoplanetLabHud'),
    initialState: { ...EXOPLANET_LAB_INITIAL_STATE },
    recordKeys: [],
  },
  galaxy: {
    id: 'galaxy',
    bodyId: 'galaxy',
    branch: 'deep_space',
    title: 'Город из звёзд',
    has3DCutaway: true,
    loadScene: () => import('./galaxy/GalaxyLabScene'),
    loadHud: () => import('./galaxy/GalaxyLabHud'),
    initialState: { ...GALAXY_LAB_INITIAL_STATE },
    recordKeys: [],
  },
};

export function getMiniLabModule(labId: string | null | undefined): MiniLabModule | null {
  if (!labId) return null;
  return MINI_LABS[labId] ?? null;
}
