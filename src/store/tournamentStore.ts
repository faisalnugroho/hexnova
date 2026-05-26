import type { GameReplay } from '../engine/replay';
import { ReplayManager } from '../engine/replay';
import type { Tournament, LeaderboardEntry, VerificationResult } from '../genlayer/client';
import {
  fetchTournaments,
  fetchLeaderboard,
  fetchVerification,
  submitReplay,
  verifyReplay,
  enterTournament,
  isContractReady,
  getContractAddress,
} from '../genlayer/client';
import { create } from 'zustand';

export interface TournamentStore {
  // Data
  tournaments: Tournament[];
  currentTournament: Tournament | null;
  leaderboard: LeaderboardEntry[];
  lastReplay: GameReplay | null;
  verification: VerificationResult | null;

  // UI state
  isLoading: boolean;
  error: string | null;
  submissionId: number | null;
  enteredTournament: boolean;

  // Contract info
  contractReady: boolean;
  contractAddress: string;

  // Actions
  loadTournaments: () => Promise<void>;
  selectTournament: (tnId: number) => Promise<void>;
  submitGameReplay: (replay: GameReplay, tnId: number) => Promise<boolean>;
  requestVerification: (subId: number) => Promise<void>;
  joinTournament: (tnId: number, entryFee: string) => Promise<boolean>;
  setLastReplay: (replay: GameReplay | null) => void;
  clearLastReplay: () => void;
}

export const useTournamentStore = create<TournamentStore>((set, get) => ({
  tournaments: [],
  currentTournament: null,
  leaderboard: [],
  lastReplay: null,
  verification: null,
  isLoading: false,
  error: null,
  submissionId: null,
  enteredTournament: false,
  contractReady: isContractReady(),
  contractAddress: getContractAddress(),

  loadTournaments: async () => {
    set({ isLoading: true, error: null });
    try {
      const tournaments = await fetchTournaments();
      set({ tournaments, isLoading: false });
    } catch (err) {
      set({ error: 'Failed to load tournaments', isLoading: false });
    }
  },

  selectTournament: async (tnId: number) => {
    set({ isLoading: true, error: null });
    try {
      const [leaderboard] = await Promise.all([
        fetchLeaderboard(tnId),
      ]);
      const tournament = get().tournaments.find(t => t.id === tnId) || null;
      set({
        currentTournament: tournament,
        leaderboard,
        isLoading: false,
        enteredTournament: false,
      });
    } catch (err) {
      set({ error: 'Failed to load tournament', isLoading: false });
    }
  },

  submitGameReplay: async (replay: GameReplay, tnId: number) => {
    set({ isLoading: true, error: null });
    try {
      const subId = await submitReplay(tnId, replay);
      set({
        submissionId: subId,
        lastReplay: replay,
        isLoading: false,
      });
      return true;
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Submission failed',
        isLoading: false,
      });
      return false;
    }
  },

  requestVerification: async (subId: number) => {
    set({ isLoading: true, error: null });
    try {
      const result = await verifyReplay(subId);
      set({ verification: result, isLoading: false });
    } catch (err) {
      set({ error: 'Verification failed', isLoading: false });
    }
  },

  joinTournament: async (tnId: number, entryFee: string) => {
    set({ isLoading: true, error: null });
    try {
      const success = await enterTournament(tnId, entryFee);
      if (success) {
        set({ enteredTournament: true, isLoading: false });
      } else {
        set({ error: 'Tournament entry failed', isLoading: false });
      }
      return success;
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Entry failed',
        isLoading: false,
      });
      return false;
    }
  },

  setLastReplay: (replay) => set({ lastReplay: replay }),
  clearLastReplay: () => set({ lastReplay: null, verification: null }),
}));
