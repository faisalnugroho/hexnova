import { useGameStore } from '../store/gameStore';
import { motion, AnimatePresence } from 'framer-motion';

const COMBO_WINDOW = 5; // moves that keep the combo alive (visual meter)

export default function GameUI() {
  const { score, bestScore, combo, maxCombo, totalCleared, floatingTexts, isMuted, toggleMute } = useGameStore();

  return (
    <div className="w-full max-w-[600px] mx-auto relative">
      {/* Score bar */}
      <div className="flex items-center justify-between px-2 mb-2">
        <div className="flex items-center gap-4">
          <div className="text-center">
            <div className="text-white/40 text-[10px] uppercase tracking-wider font-medium">Score</div>
            <motion.div
              key={score}
              initial={{ scale: 1.25, color: '#67e8f9' }}
              animate={{ scale: 1, color: '#ffffff' }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="text-white text-xl font-bold tabular-nums"
            >
              {score.toLocaleString()}
            </motion.div>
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
          {/* Combo indicator with punch */}
          <AnimatePresence>
            {combo > 1 && (
              <motion.div
                initial={{ scale: 0, opacity: 0, rotate: -8 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/30"
              >
                <span className="text-fuchsia-300 text-sm font-black tabular-nums">×{combo}</span>
                <span className="text-fuchsia-400/60 text-[9px] uppercase tracking-wide">combo</span>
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

      {/* Combo meter — thin bar that fills with combo */}
      <div className="h-[3px] w-full bg-white/5 rounded-full overflow-hidden mb-1">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300"
          animate={{
            width: `${Math.min((combo / COMBO_WINDOW) * 100, 100)}%`,
            opacity: combo > 0 ? 1 : 0,
          }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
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
