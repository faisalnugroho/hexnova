import type { HexCoord, HexPiece, CellColor, CellState } from './types';
import { COLORS, hexKey } from './types';

let pieceIdCounter = 0;
function nextId(): string {
  return `piece-${++pieceIdCounter}`;
}

// Predefined shape templates (relative to origin cell at 0,0)
const SHAPES: HexCoord[][] = [
  // Single
  [{ q: 0, r: 0 }],
  // Line of 2
  [{ q: 0, r: 0 }, { q: 1, r: 0 }],
  // Line of 3
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }],
  // Triangle of 3
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }],
  // Line of 4
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 }],
  // Zigzag 4
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 2, r: -1 }],
  // Diamond 4
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }, { q: 1, r: 1 }],
  // Honeycomb 4
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 1, r: 1 }],
  // Line of 5
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 }, { q: 4, r: 0 }],
  // Zigzag 5
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 2, r: -1 }, { q: 2, r: -2 }],
  // Cross 5
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: -1, r: 0 }, { q: 0, r: 1 }, { q: 0, r: -1 }],
  // Plus 5
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }, { q: 1, r: 1 }],
  // Big triangle 5
  [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 0, r: 1 }, { q: 1, r: 1 }],
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Generate a piece at the given origin
export function generatePiece(color?: CellColor): HexPiece {
  const shape = pickRandom(SHAPES);
  const pieceColor = color ?? pickRandom(COLORS);

  // Center the piece around its centroid
  let cq = 0, cr = 0;
  for (const cell of shape) { cq += cell.q; cr += cell.r; }
  const origin: HexCoord = {
    q: Math.round(cq / shape.length),
    r: Math.round(cr / shape.length),
  };

  const cells = shape.map(c => ({ q: c.q, r: c.r }));

  return {
    id: nextId(),
    cells,
    color: pieceColor,
    origin,
  };
}

// Generate N pieces, ensuring some color variety
export function generateTray(count: number): HexPiece[] {
  const pieces: HexPiece[] = [];
  const usedColors = new Set<CellColor>();
  for (let i = 0; i < count; i++) {
    // Ensure at least 2 different colors in the tray
    let color: CellColor | undefined;
    if (usedColors.size < 2 && i === count - 1) {
      const remaining = COLORS.filter(c => !usedColors.has(c));
      color = remaining.length > 0 ? pickRandom(remaining) : undefined;
    }
    const piece = generatePiece(color);
    usedColors.add(piece.color);
    pieces.push(piece);
  }
  return pieces;
}

// Check if a piece can be placed at a given hex on the board
export function canPlacePiece(
  boardCells: Map<string, CellState>,
  piece: HexPiece,
  targetHex: HexCoord
): boolean {
  // Translate piece cells to target position (relative to piece origin)
  const dq = targetHex.q - piece.origin.q;
  const dr = targetHex.r - piece.origin.r;

  for (const cell of piece.cells) {
    const q = cell.q + dq;
    const r = cell.r + dr;
    const key = hexKey(q, r);
    const existing = boardCells.get(key);

    // Cell must exist on the board and be empty
    if (!existing || existing.color !== null) {
      return false;
    }
  }
  return true;
}

// Get all valid placement positions for a piece on the board
export function getValidPlacements(
  boardCells: Map<string, CellState>,
  piece: HexPiece,
  _boardRadius: number,
): HexCoord[] {
  const valid: HexCoord[] = [];
  const checked = new Set<string>();

  for (const [, cell] of boardCells) {
    if (cell.color !== null) continue;
    if (checked.has(hexKey(cell.q, cell.r))) continue;
    checked.add(hexKey(cell.q, cell.r));

    if (canPlacePiece(boardCells, piece, { q: cell.q, r: cell.r })) {
      valid.push({ q: cell.q, r: cell.r });
    }
  }
  return valid;
}

// Check if there are any valid moves left
export function hasValidMoves(
  boardCells: Map<string, CellState>,
  tray: HexPiece[],
  boardRadius: number,
): boolean {
  for (const piece of tray) {
    const placements = getValidPlacements(boardCells, piece, boardRadius);
    if (placements.length > 0) return true;
  }
  return false;
}
