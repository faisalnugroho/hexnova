import type { CellColor, CellState, HexCoord, HexPiece } from './types';
import {
  MIN_MATCH, hexKey, hexNeighbors,
} from './types';

export type MatchGroup = {
  cells: CellState[];
  color: CellColor;
};

export type MatchResult = {
  groups: MatchGroup[];
  totalCleared: number;
  comboLevel: number; // 0 = no combo, 1+ = chain reactions
};

// Flood-fill to find connected same-color group
export function findConnectedGroup(
  cells: Map<string, CellState>,
  start: CellState,
): CellState[] {
  if (!start.color) return [];

  const visited = new Set<string>();
  const group: CellState[] = [];
  const stack: CellState[] = [start];

  while (stack.length > 0) {
    const current = stack.pop()!;
    const key = hexKey(current.q, current.r);

    if (visited.has(key)) continue;
    if (current.color !== start.color) continue;

    visited.add(key);
    group.push(current);

    for (const neighbor of hexNeighbors(current)) {
      const nKey = hexKey(neighbor.q, neighbor.r);
      const nCell = cells.get(nKey);
      if (nCell && !visited.has(nKey) && nCell.color === start.color) {
        stack.push(nCell);
      }
    }
  }

  return group;
}

// Find ALL connected same-color groups on the board
export function findAllGroups(
  cells: Map<string, CellState>,
): MatchGroup[] {
  const visited = new Set<string>();
  const groups: MatchGroup[] = [];

  for (const [, cell] of cells) {
    const key = hexKey(cell.q, cell.r);
    if (visited.has(key) || !cell.color) continue;

    const group = findConnectedGroup(cells, cell);
    for (const c of group) visited.add(hexKey(c.q, c.r));

    groups.push({ cells: group, color: cell.color });
  }

  return groups;
}

// Find groups that meet the minimum match threshold
export function findMatches(
  cells: Map<string, CellState>,
): MatchGroup[] {
  return findAllGroups(cells).filter(g => g.cells.length >= MIN_MATCH);
}

// Clear matched cells and return the number cleared
export function clearMatches(
  cells: Map<string, CellState>,
  matches: MatchGroup[],
): number {
  let cleared = 0;
  for (const group of matches) {
    for (const cell of group.cells) {
      const key = hexKey(cell.q, cell.r);
      const existing = cells.get(key);
      if (existing) {
        existing.color = null;
        existing.matched = false;
        existing.matchId = -1;
        cleared++;
      }
    }
  }
  return cleared;
}

// Calculate score for a match with combo multiplier
export function calculateScore(
  totalCleared: number,
  comboLevel: number,
): { baseScore: number; multiplier: number; total: number } {
  // Base: 10 points per cell cleared
  const baseScore = totalCleared * 10;
  // Combo multiplier: 1x, 1.5x, 2x, 3x, 5x...
  const multiplier = comboLevel === 0 ? 1
    : comboLevel === 1 ? 1.5
    : comboLevel === 2 ? 2
    : comboLevel === 3 ? 3
    : comboLevel * 1.5;
  const total = Math.floor(baseScore * multiplier);
  return { baseScore, multiplier, total };
}

// Process the board after a placement: find matches, clear them, detect chain potential
export function processBoardState(
  cells: Map<string, CellState>,
): { matches: MatchGroup[]; hasPotentialChain: boolean } {
  const matches = findMatches(cells);

  // Check if clearing these matches might create new matches (chain potential)
  let hasPotentialChain = false;
  if (matches.length > 0) {
    // Simulate clearing and check for new groups
    const simCells = new Map(cells);
    for (const [key, cell] of simCells) {
      simCells.set(key, { ...cell });
    }

    for (const group of matches) {
      for (const cell of group.cells) {
        const sKey = hexKey(cell.q, cell.r);
        const sCell = simCells.get(sKey);
        if (sCell) sCell.color = null;
      }
    }

    const afterGroups = findAllGroups(simCells);
    hasPotentialChain = afterGroups.some(g => g.cells.length >= MIN_MATCH);
  }

  return { matches, hasPotentialChain };
}

// Scan the board for matches after a placement
export function scanForMatches(cells: Map<string, CellState>): MatchResult {
  // Mark all cells as unmatched initially
  for (const [, cell] of cells) {
    cell.matched = false;
    cell.matchId = -1;
  }

  const allMatches = findMatches(cells);
  const totalCleared = allMatches.length > 0 ? clearMatches(cells, allMatches) : 0;

  // Check for chain reactions
  const chainResult = processBoardState(cells);
  const comboLevel = chainResult.hasPotentialChain ? 1 : 0;

  return {
    groups: allMatches,
    totalCleared,
    comboLevel,
  };
}

// Simulate placing a piece WITHOUT mutating the real board: returns the
// connected same-color groups (size >= MIN_MATCH) that this placement
// would create, so the UI can preview the reward before committing.
export function previewMatches(
  boardCells: Map<string, CellState>,
  piece: HexPiece,
  target: HexCoord,
): MatchGroup[] {
  const dq = target.q - piece.origin.q;
  const dr = target.r - piece.origin.r;

  // Build a simulated cell map with the piece placed on top
  const sim = new Map<string, CellState>();
  for (const [key, cell] of boardCells) {
    sim.set(key, { ...cell });
  }
  for (const cell of piece.cells) {
    const q = cell.q + dq;
    const r = cell.r + dr;
    const key = hexKey(q, r);
    const existing = sim.get(key);
    if (!existing || existing.color !== null) return []; // invalid placement
    sim.set(key, { q, r, color: piece.color, matched: false, matchId: -1 });
  }

  // Find groups touching the newly placed cells
  const seen = new Set<string>();
  const groups: MatchGroup[] = [];
  for (const cell of piece.cells) {
    const q = cell.q + dq;
    const r = cell.r + dr;
    const start = sim.get(hexKey(q, r))!;
    const key = hexKey(q, r);
    if (seen.has(key)) continue;

    const group = findConnectedGroup(sim, start);
    for (const c of group) seen.add(hexKey(c.q, c.r));
    if (group.length >= MIN_MATCH) {
      groups.push({ cells: group, color: piece.color });
    }
  }
  return groups;
}
