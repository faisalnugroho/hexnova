import { create } from 'zustand';
import type {
  BoardState, CellState, HexPiece, HexCoord, GamePhase,
} from '../engine/types';
import {
  hexKey, generateBoard,
} from '../engine/types';
import { generateTray, canPlacePiece, hasValidMoves, getValidPlacements } from '../engine/pieces';
import type { MatchGroup } from '../engine/matching';
import { scanForMatches, calculateScore } from '../engine/matching';
import { ReplayManager } from '../engine/replay';
import type { GameReplay } from '../engine/replay';

const BOARD_RADIUS = 6;
const TRAY_SIZE = 3;
const STORAGE_KEY = 'hexnova_save';

interface Particle {
  id: string;
  x: number;
  y: number;
  color: string;
}

interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface GameStore {
  board: BoardState;
  tray: HexPiece[];
  selectedPiece: HexPiece | null;
  dragPosition: { x: number; y: number } | null;
  validPlacements: HexCoord[];
  hoveredHex: HexCoord | null;
  phase: GamePhase;
  score: number;
  bestScore: number;
  combo: number;
  maxCombo: number;
  totalCleared: number;
  animationQueue: MatchGroup[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  isMuted: boolean;
  showGameOver: boolean;
  // Replay system
  replayManager: ReplayManager;
  activeReplay: GameReplay | null;

  // Actions
  initGame: () => void;
  placePiece: (piece: HexPiece, hex: HexCoord) => void;
  selectPiece: (piece: HexPiece | null) => void;
  updateDrag: (x: number, y: number, boardRect: DOMRect) => void;
  updateHover: (hex: HexCoord | null) => void;
  refreshTray: () => void;
  toggleMute: () => void;
  addParticles: (particles: Particle[]) => void;
  addFloatingText: (text: FloatingText) => void;
  clearParticles: () => void;
  clearFloatingTexts: () => void;
  dismissGameOver: () => void;
  checkGameOver: () => void;
  getReplay: () => GameReplay | null;
}

export const useGameStore = create<GameStore>((set, get) => ({
  board: generateBoard(BOARD_RADIUS),
  tray: [],
  selectedPiece: null,
  dragPosition: null,
  validPlacements: [],
  hoveredHex: null,
  phase: 'playing',
  score: 0,
  bestScore: 0,
  combo: 0,
  maxCombo: 0,
  totalCleared: 0,
  animationQueue: [],
  particles: [],
  floatingTexts: [],
  isMuted: false,
  showGameOver: false,
  replayManager: new ReplayManager(BOARD_RADIUS, TRAY_SIZE),
  activeReplay: null,

  initGame: () => {
    const saved = loadGame();
    if (saved) {
      set({
        board: saved.board,
        tray: saved.tray,
        score: saved.score,
        bestScore: saved.bestScore,
        combo: 0,
        maxCombo: saved.maxCombo,
        totalCleared: saved.totalCleared,
        phase: 'playing',
        selectedPiece: null,
        dragPosition: null,
        validPlacements: [],
        hoveredHex: null,
        animationQueue: [],
        showGameOver: false,
      });
    } else {
      const board = generateBoard(BOARD_RADIUS);
      const tray = generateTray(TRAY_SIZE);
      const replayManager = state.replayManager;
      replayManager.startRecording(board.cells);
      set({
        board,
        tray,
        score: 0,
        combo: 0,
        maxCombo: 0,
        totalCleared: 0,
        phase: 'playing',
        selectedPiece: null,
        dragPosition: null,
        validPlacements: [],
        hoveredHex: null,
        animationQueue: [],
        showGameOver: false,
        activeReplay: null,
      });
    }
  },

  placePiece: (piece, hex) => {
    const state = get();
    if (state.phase !== 'playing') return;

    if (!canPlacePiece(state.board.cells, piece, hex)) return;

    // Record move in replay
    state.replayManager.recordMove(piece, hex, state.board.cells);

    // Place the piece
    const newCells = new Map(state.board.cells);
    const dq = hex.q - piece.origin.q;
    const dr = hex.r - piece.origin.r;
    const placedCells: CellState[] = [];

    for (const cell of piece.cells) {
      const q = cell.q + dq;
      const r = cell.r + dr;
      const key = hexKey(q, r);
      const newCell: CellState = { q, r, color: piece.color, matched: false, matchId: -1 };
      newCells.set(key, newCell);
      placedCells.push(newCell);
    }

    // Replace the piece in the tray
    const newTray = state.tray.map(p =>
      p.id === piece.id ? null : p
    ).filter(Boolean) as HexPiece[];
    const newPiece = newTray.length < TRAY_SIZE ? generateTray(TRAY_SIZE - newTray.length) : [];
    const tray = [...newTray, ...newPiece];

    // Scan for matches
    const board = { ...state.board, cells: newCells };
    const result = scanForMatches(newCells, placedCells);

    let phase: GamePhase = 'playing';
    if (result.groups.length > 0) {
      phase = 'animating';
    }

    const newCombo = result.groups.length > 0 ? state.combo + 1 : 0;
    const { total: scoreGain } = calculateScore(result.totalCleared, newCombo - 1);

    set({
      board,
      tray,
      selectedPiece: null,
      dragPosition: null,
      validPlacements: [],
      hoveredHex: null,
      phase,
      score: state.score + scoreGain,
      combo: newCombo,
      maxCombo: Math.max(state.maxCombo, newCombo),
      totalCleared: state.totalCleared + result.totalCleared,
      animationQueue: result.groups,
    });

    // Save
    setTimeout(() => saveGame(get()), 100);
  },

  selectPiece: (piece) => {
    const state = get();
    if (state.phase !== 'playing') return;

    if (piece) {
      const placements = getValidPlacements(state.board.cells, piece, BOARD_RADIUS);
      set({ selectedPiece: piece, validPlacements: placements });
    } else {
      set({ selectedPiece: null, validPlacements: [], hoveredHex: null });
    }
  },

  updateDrag: (x, y, boardRect) => {
    set({
      dragPosition: {
        x: x - boardRect.left,
        y: y - boardRect.top,
      },
    });
  },

  updateHover: (hex) => {
    set({ hoveredHex: hex });
  },

  refreshTray: () => {
    const state = get();
    if (state.phase !== 'playing') return;
    set({ tray: generateTray(TRAY_SIZE), selectedPiece: null, validPlacements: [] });
  },

  toggleMute: () => set(s => ({ isMuted: !s.isMuted })),

  addParticles: (particles) => {
    set(s => ({ particles: [...s.particles, ...particles] }));
    setTimeout(() => {
      set(s => ({ particles: s.particles.filter(p => !particles.find(np => np.id === p.id)) }));
    }, 1200);
  },

  addFloatingText: (text) => {
    set(s => ({ floatingTexts: [...s.floatingTexts, text] }));
    setTimeout(() => {
      set(s => ({ floatingTexts: s.floatingTexts.filter(t => t.id !== text.id) }));
    }, 1500);
  },

  clearParticles: () => set({ particles: [] }),
  clearFloatingTexts: () => set({ floatingTexts: [] }),

  dismissGameOver: () => {
    set({ showGameOver: false });
    get().initGame();
  },

  checkGameOver: () => {
    const state = get();
    if (!hasValidMoves(state.board.cells, state.tray, BOARD_RADIUS)) {
      // End replay recording
      const replay = state.replayManager.endRecording(
        state.score,
        state.totalCleared,
        state.maxCombo,
        state.board.cells,
      );
      set({
        phase: 'gameover',
        showGameOver: true,
        bestScore: Math.max(state.score, state.bestScore),
        activeReplay: replay,
      });
      clearGame();
    }
  },

  getReplay: () => {
    return get().activeReplay;
  },
}));

// Local persistence
function saveGame(state: GameStore) {
  try {
    const data = {
      board: {
        cells: Array.from(state.board.cells.entries()).map(([key, cell]) => ({
          key, q: cell.q, r: cell.r, color: cell.color,
        })),
        radius: state.board.radius,
      },
      tray: state.tray.map(p => ({
        id: p.id, cells: p.cells, color: p.color, origin: p.origin,
      })),
      score: state.score,
      bestScore: state.bestScore,
      maxCombo: state.maxCombo,
      totalCleared: state.totalCleared,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* noop */ }
}

function loadGame(): {
  board: BoardState; tray: HexPiece[]; score: number;
  bestScore: number; maxCombo: number; totalCleared: number;
} | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);

    const cells = new Map<string, CellState>();
    for (const c of data.board.cells) {
      cells.set(c.key, { q: c.q, r: c.r, color: c.color, matched: false, matchId: -1 });
    }
    const board: BoardState = { cells, radius: data.board.radius };

    const tray: HexPiece[] = data.tray.map((p: any) => ({
      id: p.id, cells: p.cells, color: p.color, origin: p.origin,
    }));

    return {
      board, tray,
      score: data.score || 0,
      bestScore: data.bestScore || 0,
      maxCombo: data.maxCombo || 0,
      totalCleared: data.totalCleared || 0,
    };
  } catch { return null; }
}

function clearGame() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* noop */ }
}
