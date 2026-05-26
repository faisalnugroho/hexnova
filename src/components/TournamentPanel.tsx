import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTournamentStore } from '../store/tournamentStore';
import { useGameStore } from '../store/gameStore';
import { ReplayManager } from '../engine/replay';
import type { Tournament } from '../genlayer/client';

interface TournamentPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function TournamentPanel({ isOpen, onClose }: TournamentPanelProps) {
  const {
    tournaments, currentTournament, leaderboard, verification,
    isLoading, error, submissionId, contractReady, contractAddress,
    loadTournaments, selectTournament, submitGameReplay,
    requestVerification, joinTournament,
  } = useTournamentStore();

  const activeReplay = useGameStore(s => s.activeReplay);
  const [selectedTnId, setSelectedTnId] = useState<number | null>(null);
  const [view, setView] = useState<'list' | 'detail' | 'submit' | 'verified'>('list');

  useEffect(() => {
    if (isOpen && tournaments.length === 0) {
      loadTournaments();
    }
  }, [isOpen]);

  useEffect(() => {
    if (submissionId !== null) {
      setView('verified');
    }
  }, [submissionId]);

  const handleSelectTournament = async (tnId: number) => {
    setSelectedTnId(tnId);
    await selectTournament(tnId);
    setView('detail');
  };

  const handleSubmit = async () => {
    if (!activeReplay || !selectedTnId) return;
    const success = await submitGameReplay(activeReplay, selectedTnId);
    if (success) {
      // Request LLM verification
      const store = useTournamentStore.getState();
      if (store.submissionId) {
        await requestVerification(store.submissionId);
      }
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'open': return 'text-emerald-400';
      case 'active': return 'text-cyan-400';
      case 'ended': return 'text-amber-400';
      case 'paid_out': return 'text-violet-400';
      default: return 'text-slate-400';
    }
  };

  const formatGEN = (wei: string) => {
    const num = parseInt(wei || '0') / 1e18;
    return num < 0.01 ? '<0.01 GEN' : `${num.toFixed(4)} GEN`;
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="bg-slate-900/90 border border-slate-700/50 rounded-2xl p-6 w-full max-w-lg backdrop-blur-xl shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-transparent">
                🏆 Tournament Arena
              </h2>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-white transition-colors text-2xl"
              >
                ×
              </button>
            </div>

            {/* Contract Info */}
            {!contractReady && (
              <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-sm text-amber-300">
                ⚠️ Contract not configured. Set <code>VITE_CONTRACT_ADDRESS</code> in .env
              </div>
            )}

            {contractReady && (
              <div className="mb-4 text-xs text-slate-500 font-mono truncate">
                Contract: {contractAddress.slice(0, 10)}...{contractAddress.slice(-8)}
              </div>
            )}

            {/* Loading */}
            {isLoading && (
              <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-300">
                {error}
              </div>
            )}

            {/* Tournament List */}
            {!isLoading && view === 'list' && (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {tournaments.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    <p className="text-lg mb-1">No tournaments yet</p>
                    <p className="text-sm">Check back soon or create one on-chain!</p>
                  </div>
                ) : (
                  tournaments.map(tn => (
                    <button
                      key={tn.id}
                      onClick={() => handleSelectTournament(tn.id)}
                      className="w-full p-4 bg-slate-800/50 border border-slate-700/50 rounded-xl hover:border-cyan-500/30 transition-all text-left group"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-white">
                          Tournament #{tn.id}
                        </span>
                        <span className={`text-xs font-medium uppercase ${statusColor(tn.status)}`}>
                          {tn.status}
                        </span>
                      </div>
                      <div className="flex gap-4 text-xs text-slate-400">
                        <span>Entry: {formatGEN(tn.entry_fee)}</span>
                        <span>Pool: {formatGEN(tn.prize_pool)}</span>
                        <span>Players: {tn.max_players}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Tournament Detail */}
            {!isLoading && view === 'detail' && currentTournament && (
              <div>
                <button
                  onClick={() => setView('list')}
                  className="text-sm text-slate-400 hover:text-white mb-4 transition-colors"
                >
                  ← Back to tournaments
                </button>

                <div className="bg-slate-800/50 rounded-xl p-4 mb-4">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-white font-semibold">Tournament #{currentTournament.id}</span>
                    <span className={`text-xs uppercase ${statusColor(currentTournament.status)}`}>
                      {currentTournament.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-slate-400">Entry Fee</div>
                    <div className="text-white">{formatGEN(currentTournament.entry_fee)}</div>
                    <div className="text-slate-400">Prize Pool</div>
                    <div className="text-cyan-400 font-semibold">{formatGEN(currentTournament.prize_pool)}</div>
                    <div className="text-slate-400">Max Players</div>
                    <div className="text-white">{currentTournament.max_players}</div>
                  </div>
                </div>

                {/* Leaderboard */}
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-slate-300 mb-2">Leaderboard</h3>
                  {leaderboard.length === 0 ? (
                    <p className="text-sm text-slate-500">No entries yet</p>
                  ) : (
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {leaderboard.map((entry, i) => (
                        <div key={i} className="flex items-center justify-between p-2 bg-slate-800/30 rounded-lg text-sm">
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500 w-5">{i + 1}.</span>
                            <span className="text-slate-300 font-mono text-xs">
                              {entry.address.slice(0, 6)}...{entry.address.slice(-4)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-white font-semibold">{entry.score}</span>
                            {entry.verified && (
                              <span className="text-emerald-400 text-xs">✓</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                {currentTournament.status === 'active' && (
                  <div className="space-y-2">
                    {activeReplay && (
                      <button
                        onClick={() => setView('submit')}
                        className="w-full py-3 bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
                      >
                        Submit Score ({activeReplay.finalScore} pts)
                      </button>
                    )}
                    <button
                      onClick={() => joinTournament(currentTournament.id, currentTournament.entry_fee)}
                      className="w-full py-2 border border-slate-600 text-slate-300 rounded-xl hover:border-cyan-500/50 transition-all text-sm"
                    >
                      Enter Tournament ({formatGEN(currentTournament.entry_fee)})
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Submit View */}
            {!isLoading && view === 'submit' && activeReplay && (
              <div>
                <button
                  onClick={() => setView('detail')}
                  className="text-sm text-slate-400 hover:text-white mb-4 transition-colors"
                >
                  ← Back
                </button>

                <div className="bg-slate-800/50 rounded-xl p-4 mb-4">
                  <h3 className="text-white font-semibold mb-3">Replay Summary</h3>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-slate-400">Final Score</div>
                    <div className="text-cyan-400 font-bold">{activeReplay.finalScore}</div>
                    <div className="text-slate-400">Total Cleared</div>
                    <div className="text-white">{activeReplay.totalCleared}</div>
                    <div className="text-slate-400">Max Combo</div>
                    <div className="text-white">{activeReplay.maxCombo}</div>
                    <div className="text-slate-400">Moves</div>
                    <div className="text-white">{activeReplay.moves.length}</div>
                    <div className="text-slate-400">Duration</div>
                    <div className="text-white">
                      {Math.round((activeReplay.endTime - activeReplay.startTime) / 1000)}s
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 mb-4">
                  Your replay will be verified by GenLayer's AI validators.
                  They check move legality, score consistency, and detect cheating patterns.
                </p>

                <button
                  onClick={handleSubmit}
                  disabled={isLoading}
                  className="w-full py-3 bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-50"
                >
                  {isLoading ? 'Submitting...' : 'Submit & Verify Replay'}
                </button>
              </div>
            )}

            {/* Verified View */}
            {!isLoading && view === 'verified' && verification && (
              <div>
                <div className={`p-4 rounded-xl mb-4 ${
                  verification.is_legitimate
                    ? 'bg-emerald-500/10 border border-emerald-500/30'
                    : 'bg-red-500/10 border border-red-500/30'
                }`}>
                  <div className="flex items-center gap-3 mb-3">
                    {verification.is_legitimate ? (
                      <span className="text-3xl">✅</span>
                    ) : (
                      <span className="text-3xl">❌</span>
                    )}
                    <div>
                      <h3 className={`font-bold text-lg ${
                        verification.is_legitimate ? 'text-emerald-400' : 'text-red-400'
                      }`}>
                        {verification.is_legitimate ? 'Verified Legitimate!' : 'Verification Failed'}
                      </h3>
                      <p className="text-sm text-slate-400">
                        Confidence: {verification.confidence}%
                      </p>
                    </div>
                  </div>

                  <div className="text-sm text-slate-300">
                    <p className="text-slate-400 mb-1">Computed Score</p>
                    <p className="text-white font-bold text-lg">{verification.computed_score}</p>
                  </div>

                  {verification.anomalies.length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs text-slate-500 mb-1">Anomalies detected:</p>
                      <ul className="text-xs text-amber-400 space-y-1">
                        {verification.anomalies.map((a, i) => (
                          <li key={i}>• {a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <button
                  onClick={onClose}
                  className="w-full py-2 border border-slate-600 text-slate-300 rounded-xl hover:border-cyan-500/50 transition-all text-sm"
                >
                  Close
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
