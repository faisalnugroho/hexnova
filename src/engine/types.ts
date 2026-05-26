// Hexagonal coordinate types using axial coordinates (q, r)
// See: https://www.redblobgames.com/grids/hexagons/

export type HexCoord = { q: number; r: number };

export type CellColor = 'cyan' | 'magenta' | 'gold' | 'emerald' | 'violet';
export const COLORS: CellColor[] = ['cyan', 'magenta', 'gold', 'emerald', 'violet'];

export const COLOR_MAP: Record<CellColor, { fill: string; glow: string; light: string }> = {
  cyan:    { fill: '#06b6d4', glow: '#67e8f9', light: '#cffafe' },
  magenta: { fill: '#d946ef', glow: '#f0abfc', light: '#fae8ff' },
  gold:    { fill: '#eab308', glow: '#fde047', light: '#fef9c3' },
  emerald: { fill: '#10b981', glow: '#6ee7b7', light: '#d1fae5' },
  violet:  { fill: '#8b5cf6', glow: '#c4b5fd', light: '#ede9fe' },
};

export type CellState = {
  q: number;
  r: number;
  color: CellColor | null;
  matched: boolean;
  matchId: number;
};

export type HexPiece = {
  id: string;
  cells: HexCoord[];
  color: CellColor;
  origin: HexCoord; // placement reference
};

export type BoardState = {
  cells: Map<string, CellState>;
  radius: number;
};

export type GamePhase = 'playing' | 'animating' | 'gameover';

export const MIN_MATCH = 5;

// Axial hex math
export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexEquals(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

// Six axial directions
export const HEX_DIRECTIONS: HexCoord[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

export function hexNeighbors(hex: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map(d => ({ q: hex.q + d.q, r: hex.r + d.r }));
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

// Hex to pixel (flat-top hexagons)
export function hexToPixel(hex: HexCoord, size: number): { x: number; y: number } {
  const x = size * (3 / 2 * hex.q);
  const y = size * (Math.sqrt(3) / 2 * hex.q + Math.sqrt(3) * hex.r);
  return { x, y };
}

export function pixelToHex(px: number, py: number, size: number): HexCoord {
  const q = (2 / 3 * px) / size;
  const r = (-1 / 3 * px + Math.sqrt(3) / 3 * py) / size;
  return hexRound({ q, r });
}

function hexRound(hex: HexCoord): HexCoord {
  let q = Math.round(hex.q);
  let r = Math.round(hex.r);
  const s = Math.round(-hex.q - hex.r);
  const dq = Math.abs(q - hex.q);
  const dr = Math.abs(r - hex.r);
  const ds = Math.abs(s - (-hex.q - hex.r));
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
}

// Generate a hexagonal board of given radius
export function generateBoard(radius: number): BoardState {
  const cells = new Map<string, CellState>();
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      const key = hexKey(q, r);
      cells.set(key, { q, r, color: null, matched: false, matchId: -1 });
    }
  }
  return { cells, radius };
}
