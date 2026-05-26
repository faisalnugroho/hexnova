import { useGameStore } from '../store/gameStore';
import { COLOR_MAP, hexToPixel } from '../engine/types';

const HEX_SIZE = 22;

export default function PieceTray() {
  const { tray, selectedPiece, selectPiece, phase } = useGameStore();

  if (phase !== 'playing') return null;

  return (
    <div className="flex items-center justify-center gap-3 p-3">
      {tray.map((piece) => {
        const isSelected = selectedPiece?.id === piece.id;
        const ci = COLOR_MAP[piece.color];

        // Calculate bounding box
        let minQ = Infinity, minR = Infinity, maxQ = -Infinity, maxR = -Infinity;
        for (const c of piece.cells) {
          minQ = Math.min(minQ, c.q); maxQ = Math.max(maxQ, c.q);
          minR = Math.min(minR, c.r); maxR = Math.max(maxR, c.r);
        }
        const w = (maxQ - minQ + 1) * HEX_SIZE * 1.5 + HEX_SIZE;
        const h = (maxR - minR + 1) * HEX_SIZE * Math.sqrt(3) + HEX_SIZE * 2;

        return (
          <button
            key={piece.id}
            onClick={() => selectPiece(isSelected ? null : piece)}
            className={`
              relative flex-shrink-0 rounded-xl border transition-all duration-200
              ${isSelected
                ? 'border-cyan-400 bg-cyan-500/10 scale-110 shadow-lg shadow-cyan-500/20'
                : 'border-white/5 bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.04]'}
            `}
            style={{ width: w + 16, height: h + 16 }}
          >
            <svg
              width={w + 16}
              height={h + 16}
              viewBox={`${-w / 2 - 8} ${-h / 2 - 8} ${w + 16} ${h + 16}`}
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
                        <stop offset="0%" stopColor={ci.light} stopOpacity="0.9" />
                        <stop offset="60%" stopColor={ci.fill} stopOpacity="0.85" />
                        <stop offset="100%" stopColor={ci.fill} stopOpacity="0.7" />
                      </radialGradient>
                    </defs>
                    <polygon
                      points={points.join(' ')}
                      fill={`url(#g-${piece.id}-${i})`}
                      stroke={ci.glow}
                      strokeWidth="1"
                      strokeOpacity="0.4"
                    />
                  </g>
                );
              })}
            </svg>
          </button>
        );
      })}

      {tray.length < 3 && (
        <button
          onClick={() => useGameStore.getState().refreshTray()}
          className="flex-shrink-0 w-10 h-10 rounded-full border border-white/10 flex items-center justify-center text-white/30 hover:text-white/50 hover:border-white/20 transition-all"
          title="Refresh tray"
        >
          ↻
        </button>
      )}
    </div>
  );
}
