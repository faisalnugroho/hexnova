import type { HexCoord, HexPiece, CellColor, CellState } from '../engine/types';
import { hexKey, generateBoard } from '../engine/types';
import { canPlacePiece } from '../engine/pieces';

/** A single recorded move in a game replay */
export interface ReplayMove {
  pieceCells: HexCoord[];
  color: CellColor;
  targetHex: HexCoord;
  pieceId: string;
  timestamp: number;
}

/** Compact replay suitable for on-chain submission */
export interface GameReplay {
  boardRadius: number;
  traySize: number;
  moves: ReplayMove[];
  finalBoard: Array<{ q: number; r: number; color: CellColor | null }>;
  finalScore: number;
  totalCleared: number;
  maxCombo: number;
  startTime: number;
  endTime: number;
}

/** Snapshot of board state for integrity verification */
export interface BoardSnapshot {
  cells: Array<{ q: number; r: number; color: CellColor | null }>;
  hash: string;
}

// Simple hash function for board state integrity
function hashBoardState(
  cells: Array<{ q: number; r: number; color: CellColor | null }>,
): string {
  const data = cells
    .sort((a, b) => a.q - b.q || a.r - b.r)
    .map(c => `${c.q},${c.r},${c.color ?? 'null'}`)
    .join('|');
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(16);
}

/** Replay manager class — records moves and generates verifiable replays */
export class ReplayManager {
  private moves: ReplayMove[] = [];
  private boardRadius: number;
  private traySize: number;
  private startTime: number = 0;
  private endTime: number = 0;
  private boardCells: Map<string, CellState> | null = null;

  constructor(boardRadius = 6, traySize = 3) {
    this.boardRadius = boardRadius;
    this.traySize = traySize;
  }

  /** Start recording a new replay */
  startRecording(initialBoard?: Map<string, CellState>): void {
    this.moves = [];
    this.startTime = Date.now();
    this.endTime = 0;
    this.boardCells = initialBoard
      ? new Map(initialBoard)
      : generateBoard(this.boardRadius).cells;
  }

  /** Record a piece placement move */
  recordMove(
    piece: HexPiece,
    targetHex: HexCoord,
    boardCells: Map<string, CellState>,
  ): void {
    // Clone board state snapshot BEFORE this move
    this.boardCells = new Map(boardCells);

    this.moves.push({
      pieceCells: piece.cells.map(c => ({ q: c.q, r: c.r })),
      color: piece.color,
      targetHex: { q: targetHex.q, r: targetHex.r },
      pieceId: piece.id,
      timestamp: Date.now(),
    });
  }

  /** Verify a replay is internally consistent (client-side check) */
  static verifyReplayLocally(replay: GameReplay): {
    valid: boolean;
    errors: string[];
    computedScore: number;
  } {
    const errors: string[] = [];
    const board = generateBoard(replay.boardRadius);

    // Replay each move
    for (let i = 0; i < replay.moves.length; i++) {
      const move = replay.moves[i];
      const piece: HexPiece = {
        id: move.pieceId,
        cells: move.pieceCells,
        color: move.color,
        origin: move.pieceCells[0],
      };

      if (!canPlacePiece(board.cells, piece, move.targetHex)) {
        errors.push(
          `Move ${i + 1}: Cannot place ${move.color} piece at ` +
          `(${move.targetHex.q},${move.targetHex.r}) — cell occupied or out of bounds`,
        );
        continue;
      }

      // Apply the move
      const dq = move.targetHex.q - piece.origin.q;
      const dr = move.targetHex.r - piece.origin.r;
      for (const cell of move.pieceCells) {
        const key = hexKey(cell.q + dq, cell.r + dr);
        const existing = board.cells.get(key);
        if (existing) {
          existing.color = move.color;
        }
      }
    }

    // Check final board matches
    const finalCells: Array<{ q: number; r: number; color: CellColor | null }> = [];
    for (const [, cell] of board.cells) {
      finalCells.push({ q: cell.q, r: cell.r, color: cell.color });
    }

    const boardHash = hashBoardState(finalCells);
    const replayHash = replay.finalBoardHash
      ? replay.finalBoardHash
      : hashBoardState(replay.finalBoard);

    if (boardHash !== replayHash) {
      errors.push(`Board hash mismatch: computed=${boardHash}, claimed=${replayHash}`);
    }

    // Basic score sanity check
    const scorePerCell = 10;
    const minPossibleScore = replay.totalCleared * scorePerCell;
    if (replay.finalScore < minPossibleScore) {
      errors.push(
        `Score too low: ${replay.finalScore} < ${minPossibleScore} ` +
        `(${replay.totalCleared} cells × ${scorePerCell})`,
      );
    }

    return {
      valid: errors.length === 0,
      errors,
      computedScore: replay.finalScore,
    };
  }

  /** End recording and produce final replay */
  endRecording(
    finalScore: number,
    totalCleared: number,
    maxCombo: number,
    finalBoard: Map<string, CellState>,
  ): GameReplay {
    this.endTime = Date.now();

    const finalBoardArray: Array<{ q: number; r: number; color: CellColor | null }> = [];
    for (const [, cell] of finalBoard) {
      finalBoardArray.push({ q: cell.q, r: cell.r, color: cell.color });
    }

    return {
      boardRadius: this.boardRadius,
      traySize: this.traySize,
      moves: [...this.moves],
      finalBoard: finalBoardArray,
      finalScore,
      totalCleared,
      maxCombo,
      startTime: this.startTime,
      endTime: this.endTime,
      finalBoardHash: hashBoardState(finalBoardArray),
    } as GameReplay & { finalBoardHash: string };
  }

  /** Export replay as JSON string for on-chain submission */
  static toSubmissionJSON(replay: GameReplay): string {
    return JSON.stringify({
      moves: replay.moves.map(m => ({
        pieceCells: m.pieceCells,
        color: m.color,
        targetHex: m.targetHex,
      })),
      finalScore: replay.finalScore,
      finalBoardHash: replay.finalBoardHash ?? '',
      totalCleared: replay.totalCleared,
      maxCombo: replay.maxCombo,
      boardRadius: replay.boardRadius,
      traySize: replay.traySize,
    });
  }
}
