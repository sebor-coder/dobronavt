import type { MiniLabModule } from '@/types/lab';
import { MARS_LAB_INITIAL_STATE } from './mars/types';
import { SUN_LAB_INITIAL_STATE } from './sun/types';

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
};

export function getMiniLabModule(labId: string | null | undefined): MiniLabModule | null {
  if (!labId) return null;
  return MINI_LABS[labId] ?? null;
}
