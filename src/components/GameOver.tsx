import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { motion } from 'framer-motion';
import { useAudio } from '../hooks/useAudio';
import { useEffect, useRef } from 'react';
import TournamentPanel from './TournamentPanel';

export default function GameOver() {
  const { showGameOver, score, bestScore, maxCombo, totalCleared, activeReplay, dismissGameOver } = useGameStore();
  const { playGameOver } = useAudio();
  const played = useRef(false);
  const [showTournament, setShowTournament] = useState(false);

  useEffect(() => {
    if (showGameOver && !played.current) {
      played.current = true;
      playGameOver();
    }
    if (!showGameOver) played.current = false;
  }, [showGameOver, playGameOver]);

  if (!showGameOver) return null;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md"
      >
        <motion.div
          initial={{ scale: 0.8, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 20 }}
          className="bg-slate-900/90 border border-white/10 rounded-2xl p-8 max-w-sm w-full mx-4 text-center backdrop-blur-xl"
        >
          <div className="text-5xl mb-4">🏆</div>
          <h2 className="text-white text-2xl font-bold mb-2">Game Over</h2>
          <p className="text-white/40 text-sm mb-6">No more moves available</p>

          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="bg-white/[0.03] rounded-xl p-3">
              <div className="text-white/30 text-[10px] uppercase tracking-wider">Score</div>
              <div className="text-white text-xl font-bold tabular-nums">{score.toLocaleString()}</div>
            </div>
            <div className="bg-white/[0.03] rounded-xl p-3">
              <div className="text-white/30 text-[10px] uppercase tracking-wider">Best</div>
              <div className="text-cyan-400 text-xl font-bold tabular-nums">{bestScore.toLocaleString()}</div>
            </div>
            <div className="bg-white/[0.03] rounded-xl p-3">
              <div className="text-white/30 text-[10px] uppercase tracking-wider">Max Combo</div>
              <div className="text-fuchsia-400 text-xl font-bold tabular-nums">×{maxCombo}</div>
            </div>
            <div className="bg-white/[0.03] rounded-xl p-3">
              <div className="text-white/30 text-[10px] uppercase tracking-wider">Cleared</div>
              <div className="text-emerald-400 text-xl font-bold tabular-nums">{totalCleared}</div>
            </div>
          </div>

          {/* Tournament submit button */}
          {activeReplay && (
            <button
              onClick={() => setShowTournament(true)}
              className="w-full mb-2 bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-bold py-3 px-6 rounded-xl hover:from-violet-400 hover:to-cyan-400 transition-all shadow-lg shadow-violet-500/20 active:scale-95"
            >
              🏆 Submit to Tournament
            </button>
          )}

          <button
            onClick={dismissGameOver}
            className="w-full bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white font-bold py-3 px-6 rounded-xl hover:from-cyan-400 hover:to-fuchsia-400 transition-all shadow-lg shadow-cyan-500/20 active:scale-95"
          >
            Play Again
          </button>
        </motion.div>
      </motion.div>

      {/* Tournament Panel */}
      <TournamentPanel
        isOpen={showTournament}
        onClose={() => setShowTournament(false)}
      />
    </>
  );
}
