import { ThemeId } from './types';

export type BrickSurfaceStyle = 'bevel' | 'circuit' | 'stone' | 'glass';

export interface BrickSwatch {
  color: string;
  highlight: string;
  border: string;
}

export interface GameTheme {
  id: ThemeId;
  name: string;
  shortDesc: string;
  swatchColor: string;
  bgBase: string;
  bgSecondary: string;
  gridColor: string;
  dangerGlow: string;
  brickStyle: BrickSurfaceStyle;
  standardPalette: Record<'1' | '2' | '3' | '4' | '5', BrickSwatch>;
  armored2: BrickSwatch;
  armored3: BrickSwatch;
  explosive: BrickSwatch;
  paddleTop: string;
  paddleMid: string;
  paddleBot: string;
  paddleCap: string;
  ballCore: string;
  ballMid: string;
  ballEdge: string;
  ballTrailRgba: string;
  // 3D Environment Tokens
  fogColor: string;
  floorBase: string;
  floorLine: string;
  wallColor: string;
  wallTrim: string;
  hemiSky: string;
  hemiGround: string;
  keyLight: string;
  rimLight: string;
  propColor: string;
  propEmissive: string;
}

export const THEMES: Record<ThemeId, GameTheme> = {
  midnight: {
    id: 'midnight',
    name: 'Gece Arduvaz',
    shortDesc: 'Klasik metalik 3D arena',
    swatchColor: '#F59E0B',
    bgBase: '#0A0F1E',
    bgSecondary: '#111827',
    gridColor: 'rgba(148, 163, 184, 0.05)',
    dangerGlow: 'rgba(239, 68, 68, 0.08)',
    brickStyle: 'bevel',
    standardPalette: {
      '1': { color: '#EF4444', highlight: '#FCA5A5', border: '#7F1D1D' },
      '2': { color: '#F59E0B', highlight: '#FCD34D', border: '#78350F' },
      '3': { color: '#10B981', highlight: '#6EE7B7', border: '#064E3B' },
      '4': { color: '#38BDF8', highlight: '#BAE6FD', border: '#0C4A6E' },
      '5': { color: '#6366F1', highlight: '#A5B4FC', border: '#312E81' },
    },
    armored2: { color: '#64748B', highlight: '#CBD5E1', border: '#94A3B8' },
    armored3: { color: '#475569', highlight: '#E2E8F0', border: '#CBD5E1' },
    explosive: { color: '#DC2626', highlight: '#FDE047', border: '#F59E0B' },
    paddleTop: '#F1F5F9',
    paddleMid: '#94A3B8',
    paddleBot: '#475569',
    paddleCap: '#F59E0B',
    ballCore: '#FFFFFF',
    ballMid: '#FDE68A',
    ballEdge: '#F59E0B',
    ballTrailRgba: '248, 250, 252',
    fogColor: '#0A0F1E',
    floorBase: '#0D1426',
    floorLine: '#1E293B',
    wallColor: '#1E293B',
    wallTrim: '#F59E0B',
    hemiSky: '#93C5FD',
    hemiGround: '#1E293B',
    keyLight: '#FFFBEB',
    rimLight: '#38BDF8',
    propColor: '#1E293B',
    propEmissive: '#38BDF8',
  },

  cyber: {
    id: 'cyber',
    name: 'Retro Siber',
    shortDesc: '80ler lazer ızgara & devre bloklar',
    swatchColor: '#22D3EE',
    bgBase: '#090414',
    bgSecondary: '#160B2E',
    gridColor: 'rgba(34, 211, 238, 0.09)',
    dangerGlow: 'rgba(236, 72, 153, 0.14)',
    brickStyle: 'circuit',
    standardPalette: {
      '1': { color: '#EC4899', highlight: '#F9A8D4', border: '#F472B6' },
      '2': { color: '#22D3EE', highlight: '#A5F3FC', border: '#67E8F9' },
      '3': { color: '#A855F7', highlight: '#D8B4FE', border: '#C084FC' },
      '4': { color: '#4ADE80', highlight: '#BBF7D0', border: '#86EFAC' },
      '5': { color: '#FACC15', highlight: '#FEF08A', border: '#FDE047' },
    },
    armored2: { color: '#1E293B', highlight: '#38BDF8', border: '#22D3EE' },
    armored3: { color: '#17153B', highlight: '#E879F9', border: '#C084FC' },
    explosive: { color: '#BE123C', highlight: '#22D3EE', border: '#FB7185' },
    paddleTop: '#CFFAFE',
    paddleMid: '#06B6D4',
    paddleBot: '#164E63',
    paddleCap: '#EC4899',
    ballCore: '#FFFFFF',
    ballMid: '#67E8F9',
    ballEdge: '#06B6D4',
    ballTrailRgba: '34, 211, 238',
    fogColor: '#090414',
    floorBase: '#0E061F',
    floorLine: '#1E3A5F',
    wallColor: '#1E1B4B',
    wallTrim: '#22D3EE',
    hemiSky: '#E879F9',
    hemiGround: '#1E1B4B',
    keyLight: '#F0FDFA',
    rimLight: '#EC4899',
    propColor: '#1E1B4B',
    propEmissive: '#EC4899',
  },

  volcanic: {
    id: 'volcanic',
    name: 'Magma Volkan',
    shortDesc: 'Obsidyen taşlar & köz atmosferi',
    swatchColor: '#F97316',
    bgBase: '#130907',
    bgSecondary: '#24100B',
    gridColor: 'rgba(249, 115, 22, 0.06)',
    dangerGlow: 'rgba(249, 115, 22, 0.16)',
    brickStyle: 'stone',
    standardPalette: {
      '1': { color: '#DC2626', highlight: '#FCA5A5', border: '#7F1D1D' },
      '2': { color: '#EA580C', highlight: '#FDBA74', border: '#7C2D12' },
      '3': { color: '#D97706', highlight: '#FDE68A', border: '#78350F' },
      '4': { color: '#B45309', highlight: '#FCD34D', border: '#451A03' },
      '5': { color: '#991B1B', highlight: '#F87171', border: '#450A0A' },
    },
    armored2: { color: '#44403C', highlight: '#A8A29E', border: '#78716C' },
    armored3: { color: '#292524', highlight: '#F97316', border: '#57534E' },
    explosive: { color: '#F97316', highlight: '#FEF08A', border: '#FDE047' },
    paddleTop: '#FED7AA',
    paddleMid: '#78716C',
    paddleBot: '#292524',
    paddleCap: '#EA580C',
    ballCore: '#FFFBEB',
    ballMid: '#FDBA74',
    ballEdge: '#EA580C',
    ballTrailRgba: '251, 146, 60',
    fogColor: '#130907',
    floorBase: '#1C0D0A',
    floorLine: '#3B1911',
    wallColor: '#292524',
    wallTrim: '#F97316',
    hemiSky: '#FDBA74',
    hemiGround: '#291510',
    keyLight: '#FFF7ED',
    rimLight: '#EA580C',
    propColor: '#292524',
    propEmissive: '#F97316',
  },

  abyss: {
    id: 'abyss',
    name: 'Derin Okyanus',
    shortDesc: 'Biyolüminesan deniz camı bloklar',
    swatchColor: '#2DD4BF',
    bgBase: '#04131D',
    bgSecondary: '#072233',
    gridColor: 'rgba(45, 212, 191, 0.055)',
    dangerGlow: 'rgba(45, 212, 191, 0.10)',
    brickStyle: 'glass',
    standardPalette: {
      '1': { color: '#0D9488', highlight: '#99F6E4', border: '#2DD4BF' },
      '2': { color: '#0284C7', highlight: '#BAE6FD', border: '#38BDF8' },
      '3': { color: '#059669', highlight: '#A7F3D0', border: '#34D399' },
      '4': { color: '#2563EB', highlight: '#BFDBFE', border: '#60A5FA' },
      '5': { color: '#F43F5E', highlight: '#FECDD3', border: '#FB7185' },
    },
    armored2: { color: '#334155', highlight: '#99F6E4', border: '#5EEAD4' },
    armored3: { color: '#1E293B', highlight: '#E0F2FE', border: '#7DD3FC' },
    explosive: { color: '#FB7185', highlight: '#CCFBF1', border: '#FDA4AF' },
    paddleTop: '#CCFBF1',
    paddleMid: '#14B8A6',
    paddleBot: '#115E59',
    paddleCap: '#38BDF8',
    ballCore: '#FFFFFF',
    ballMid: '#99F6E4',
    ballEdge: '#14B8A6',
    ballTrailRgba: '94, 234, 212',
    fogColor: '#04131D',
    floorBase: '#061B29',
    floorLine: '#0F384C',
    wallColor: '#0F293A',
    wallTrim: '#2DD4BF',
    hemiSky: '#99F6E4',
    hemiGround: '#082F49',
    keyLight: '#F0FDFA',
    rimLight: '#38BDF8',
    propColor: '#0F293A',
    propEmissive: '#2DD4BF',
  },
};

export const THEME_LIST: GameTheme[] = [
  THEMES.midnight,
  THEMES.cyber,
  THEMES.volcanic,
  THEMES.abyss,
];
