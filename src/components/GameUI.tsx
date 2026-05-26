import { useGameStore } from '../store/gameStore';
import { motion, AnimatePresence } from 'framer-motion';

export default function GameUI() {
  const { score, bestScore, combo, maxCombo, totalCleared, floatingTexts, isMuted, toggleMute } = useGameStore();

  return (
    <div className="w-full max-w-[600px] mx-auto">
      {/* Score bar */}
      <div className="flex items-center justify-between px-2 mb-2">
        <div className="flex items-center gap-4">
          <div className="text-center">
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-medium">Score</div>
            <div className="text-white text-xl font-bold tabular-nums">{score.toLocaleString()}</div>
          </div>
          <div className="text-center">
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-medium">Best</div>
            <div className="text-white/50 text-sm font-medium tabular-nums">{bestScore.toLocaleString()}</div>
          </div>
          <div className="text-center">
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-medium">Cleared</div>
            <div className="text-white/50 text-sm font-medium tabular-nums">{totalCleared}</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Combo indicator */}
          <AnimatePresence>
            {combo > 1 && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                className="text-cyan-400 text-sm font-bold tabular-nums"
              >
                ×{combo}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Max combo */}
          <div className="text-white/20 text-xs">
            max {maxCombo}x
          </div>

          {/* Mute toggle */}
          <button
            onClick={toggleMute}
            className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center text-white/30 hover:text-white/50 hover:border-white/20 transition-all text-sm"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      {/* Floating score texts */}
      {floatingTexts.map(ft => (
        <motion.div
          key={ft.id}
          initial={{ opacity: 1, y: 0, scale: 0.5 }}
          animate={{ opacity: 0, y: -60, scale: 1.2 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          className="absolute pointer-events-none z-50 font-bold text-lg"
          style={{ left: ft.x, top: ft.y, color: ft.color, textShadow: `0 0 10px ${ft.color}` }}
        >
          {ft.text}
        </motion.div>
      ))}
    </div>
  );
}
