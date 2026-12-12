export type SymbolKind =
  | 'circle'
  | 'square'
  | 'triangle'
  | 'star'
  | 'diamond'
  | 'cross'
  | 'wave'
  | 'drop'
  | 'hex';

export interface BlockColorDef {
  id: number;
  name: string;
  fill: string;
  light: string;
  dark: string;
  glow: string;
  symbol: SymbolKind;
}

export const BLOCK_COLORS: BlockColorDef[] = [
  { id: 0, name: 'Vermelho', fill: '#ef476f', light: '#ff7597', dark: '#b82549', glow: 'rgba(239,71,111,0.5)', symbol: 'circle' },
  { id: 1, name: 'Ciano', fill: '#06d6a0', light: '#4bf3c5', dark: '#039b73', glow: 'rgba(6,214,160,0.5)', symbol: 'square' },
  { id: 2, name: 'Dourado', fill: '#ffd166', light: '#ffe39c', dark: '#d49b1a', glow: 'rgba(255,209,102,0.5)', symbol: 'star' },
  { id: 3, name: 'Azul', fill: '#3b82f6', light: '#75abff', dark: '#1d56be', glow: 'rgba(59,130,246,0.5)', symbol: 'triangle' },
  { id: 4, name: 'Roxo', fill: '#a855f7', light: '#cb8eff', dark: '#7928ca', glow: 'rgba(168,85,247,0.5)', symbol: 'diamond' },
  { id: 5, name: 'Laranja', fill: '#fb923c', light: '#ffb87a', dark: '#c96212', glow: 'rgba(251,146,60,0.5)', symbol: 'cross' },
  { id: 6, name: 'Rosa', fill: '#ec4899', light: '#ff85c2', dark: '#b32069', glow: 'rgba(236,72,153,0.5)', symbol: 'drop' },
  { id: 7, name: 'Turquesa', fill: '#14b8a6', light: '#4de3d2', dark: '#0b7e72', glow: 'rgba(20,184,166,0.5)', symbol: 'wave' },
  { id: 8, name: 'Âmbar', fill: '#d97706', light: '#f59e0b', dark: '#92400e', glow: 'rgba(217,119,6,0.5)', symbol: 'hex' },
];

export type BlockStyleId = 'wood' | 'jelly' | 'neon' | 'crystal' | 'pixel' | 'gold';
export type ConfettiStyleId = 'classic' | 'stars' | 'shred' | 'petals' | 'fireworks' | 'gold';
export type SoundPackId = 'marimba' | 'bell' | 'chiptune' | 'wood';

export interface WorldDef {
  id: number;
  name: string;
  featured: string;
  range: [number, number];
  bgTop: string;
  bgBottom: string;
  boardBg: string;
  boardFrame: string;
  gridLine: string;
  wallColor: string;
  accent: string;
}

export const WORLDS: WorldDef[] = [
  { id: 1, name: 'Marcenaria', featured: 'Porta de Gelo', range: [1, 25], bgTop: '#241a35', bgBottom: '#160f22', boardBg: '#2b203d', boardFrame: '#4a3868', gridLine: 'rgba(255,255,255,0.06)', wallColor: '#5c4d73', accent: '#f59e0b' },
  { id: 2, name: 'Doceria', featured: 'Blocos com Seta', range: [26, 50], bgTop: '#331830', bgBottom: '#1e0d1d', boardBg: '#3e1f3a', boardFrame: '#6a3863', gridLine: 'rgba(255,220,245,0.07)', wallColor: '#7a4971', accent: '#f472b6' },
  { id: 3, name: 'Gelo', featured: 'Bloco Congelado', range: [51, 75], bgTop: '#13283c', bgBottom: '#0b1826', boardBg: '#17324b', boardFrame: '#2d5b85', gridLine: 'rgba(180,230,255,0.08)', wallColor: '#3a668c', accent: '#38bdf8' },
  { id: 4, name: 'Selva', featured: 'Paredes Densas', range: [76, 100], bgTop: '#132a1e', bgBottom: '#0a1911', boardBg: '#173425', boardFrame: '#2d6246', gridLine: 'rgba(190,255,210,0.07)', wallColor: '#3d6b52', accent: '#34d399' },
  { id: 5, name: 'Oficina', featured: 'Engrenagens', range: [101, 125], bgTop: '#27242d', bgBottom: '#17151b', boardBg: '#302c38', boardFrame: '#554f63', gridLine: 'rgba(255,255,255,0.06)', wallColor: '#676075', accent: '#fb923c' },
  { id: 6, name: 'Neon', featured: 'Tabuleiro Escuro', range: [126, 150], bgTop: '#120d26', bgBottom: '#080514', boardBg: '#171033', boardFrame: '#3c257a', gridLine: 'rgba(168,85,247,0.12)', wallColor: '#483482', accent: '#c084fc' },
  { id: 7, name: 'Deserto', featured: 'Areia & Cobre', range: [151, 175], bgTop: '#322216', bgBottom: '#1d130b', boardBg: '#3d2a1c', boardFrame: '#6e4d34', gridLine: 'rgba(255,225,185,0.07)', wallColor: '#7a593f', accent: '#fbbf24' },
  { id: 8, name: 'Oceano', featured: 'Corais Profundos', range: [176, 200], bgTop: '#0d2633', bgBottom: '#06151e', boardBg: '#113040', boardFrame: '#225975', gridLine: 'rgba(150,240,255,0.07)', wallColor: '#30637d', accent: '#2dd4bf' },
  { id: 9, name: 'Cosmos', featured: 'Gravidade Zero', range: [201, 225], bgTop: '#191436', bgBottom: '#0a081a', boardBg: '#201a44', boardFrame: '#45388c', gridLine: 'rgba(210,200,255,0.08)', wallColor: '#524794', accent: '#818cf8' },
  { id: 10, name: 'Ouro', featured: 'Metais Nobres', range: [226, 250], bgTop: '#2e2412', bgBottom: '#1a1408', boardBg: '#3a2d16', boardFrame: '#785d2d', gridLine: 'rgba(255,235,160,0.08)', wallColor: '#826a3b', accent: '#facc15' },
];

export function worldForLevel(levelIndex: number): WorldDef {
  if (levelIndex <= 250) {
    const idx = Math.min(WORLDS.length - 1, Math.max(0, Math.floor((levelIndex - 1) / 25)));
    return WORLDS[idx];
  }
  const cycle = Math.floor((levelIndex - 251) / 25) % WORLDS.length;
  return WORLDS[cycle];
}

export const CONFETTI_PALETTES: Record<ConfettiStyleId, string[]> = {
  classic: ['#ef476f', '#06d6a0', '#ffd166', '#3b82f6', '#a855f7', '#fb923c', '#ffffff'],
  stars: ['#ffd166', '#fef08a', '#38bdf8', '#c084fc', '#ffffff'],
  shred: ['#ff6b6b', '#4ecdc4', '#ffe66d', '#95e1d3', '#f38181'],
  petals: ['#f472b6', '#fbcfe8', '#fb7185', '#fde047', '#ffffff'],
  fireworks: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#e879f9', '#ffffff'],
  gold: ['#facc15', '#fef08a', '#eab308', '#fbbf24', '#ffffff'],
};
