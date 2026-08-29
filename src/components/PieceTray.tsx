import { useGameStore } from '../store/gameStore';
import { COLOR_MAP, hexToPixel } from '../engine/types';
import { motion, AnimatePresence } from 'framer-motion';

const HEX_SIZE = 20;

export default function PieceTray() {
  const { tray, selectedPiece, selectPiece, phase } = useGameStore();

  if (phase !== 'playing') return null;

  return (
    <div className="w-full max-w-[600px] mx-auto">
      {/* Hint line */}
      <p className="text-center text-white/25 text-[10px] uppercase tracking-widest mb-2">
        Tap a piece · drag onto the board · match <span className="text-cyan-300/70 font-bold">5+</span> same color
      </p>

      <div className="flex items-center justify-center gap-3 p-3 min-h-[110px]">
        <AnimatePresence mode="popLayout">
          {tray.map((piece) => {
            const isSelected = selectedPiece?.id === piece.id;
            const ci = COLOR_MAP[piece.color];
            const cellCount = piece.cells.length;

            // Calculate bounding box
            let minQ = Infinity, minR = Infinity, maxQ = -Infinity, maxR = -Infinity;
            for (const c of piece.cells) {
              minQ = Math.min(minQ, c.q); maxQ = Math.max(maxQ, c.q);
              minR = Math.min(minR, c.r); maxR = Math.max(maxR, c.r);
            }
            const w = (maxQ - minQ + 1) * HEX_SIZE * 1.5 + HEX_SIZE;
            const h = (maxR - minR + 1) * HEX_SIZE * Math.sqrt(3) + HEX_SIZE * 2;

            return (
              <motion.button
                key={piece.id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.6 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.5 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                onClick={() => selectPiece(isSelected ? null : piece)}
                className={`
                  relative flex-shrink-0 rounded-xl border transition-colors duration-200 touch-none
                  ${isSelected
                    ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/20'
                    : 'border-white/5 bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.04]'}
                `}
                style={{ width: w + 20, height: h + 20 }}
                aria-label={`Select ${cellCount}-cell ${piece.color} piece`}
              >
                <svg
                  width={w + 20}
                  height={h + 20}
                  viewBox={`${-w / 2 - 10} ${-h / 2 - 10} ${w + 20} ${h + 20}`}
                  className="pointer-events-none"
                  style={{ position: 'absolute', top: 0, left: 0 }}
                >
                  {piece.cells.map((cell, i) => {
                    const pos = hexToPixel(cell, HEX_SIZE);
                    const points: string[] = [];
                    for (let a = 0; a < 6; a++) {
                      const angle = Math.PI / 180 * (60 * a - 30);
                      points.push(`${pos.x + HEX_SIZE * Math.cos(angle)},${pos.y + HEX_SIZE * Math.sin(angle)}`);
                    }

                    return (
                      <g key={i}>
                        <defs>
                          <radialGradient id={`g-${piece.id}-${i}`}>
                            <stop offset="0%" stopColor={ci.light} stopOpacity="0.95" />
                            <stop offset="60%" stopColor={ci.fill} stopOpacity="0.9" />
                            <stop offset="100%" stopColor={ci.fill} stopOpacity="0.75" />
                          </radialGradient>
                        </defs>
                        <polygon
                          points={points.join(' ')}
                          fill={`url(#g-${piece.id}-${i})`}
                          stroke={ci.glow}
                          strokeWidth="1"
                          strokeOpacity="0.5"
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Size badge */}
                <span
                  className={`
                    absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1
                    rounded-full text-[10px] font-bold flex items-center justify-center
                    tabular-nums pointer-events-none
                    ${cellCount >= 5
                      ? 'bg-amber-400 text-slate-900'
                      : 'bg-slate-700/80 text-white/70'}
                  `}
                >
                  {cellCount}
                </span>
              </motion.button>
            );
          })}
        </AnimatePresence>

        {tray.length < 3 && (
          <button
            onClick={() => useGameStore.getState().refreshTray()}
            className="flex-shrink-0 w-10 h-10 rounded-full border border-white/10 flex items-center justify-center text-white/30 hover:text-white/50 hover:border-white/20 hover:rotate-180 transition-all duration-300"
            title="Refresh tray"
          >
            ↻
          </button>
        )}
      </div>
    </div>
  );
}
