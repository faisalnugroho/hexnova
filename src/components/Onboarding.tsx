import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const SEEN_KEY = 'hexnova_seen_tutorial';

const STEPS = [
  {
    icon: '🔷',
    color: '#22d3ee',
    title: 'Place pieces',
    body: 'Pick a piece from the tray, then drag it onto any empty cells of the hex board.',
  },
  {
    icon: '🔗',
    color: '#e879f9',
    title: 'Match 5+ to clear',
    body: 'Connect 5 or more hexes of the SAME color (touching sides). Cleared hexes free up space and score points.',
  },
  {
    icon: '⚡',
    color: '#fbbf24',
    title: 'Chain combos',
    body: 'Clear matches on consecutive moves to build combo multipliers — ×1.5, ×2, ×3 and beyond.',
  },
  {
    icon: '💀',
    color: '#f87171',
    title: 'No moves = game over',
    body: 'The run ends when NONE of your tray pieces fit anywhere. Keep the board open, plan ahead!',
  },
];

export default function Onboarding() {
  const [open, setOpen] = useState(() => {
    // lazy initializer — no setState-in-effect needed
    try { return !localStorage.getItem(SEEN_KEY); } catch { return false; }
  });
  const [step, setStep] = useState(0);

  const close = () => {
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* noop */ }
    setOpen(false);
  };

  const next = () => {
    if (step < STEPS.length - 1) setStep(step + 1);
    else close();
  };

  return (
    <>
      {/* Help button — always available */}
      <button
        onClick={() => { setStep(0); setOpen(true); }}
        className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center text-white/30 hover:text-white/50 hover:border-white/20 transition-all text-sm"
        title="How to play"
        aria-label="How to play"
      >
        ?
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-md px-4"
            onClick={close}
          >
            <motion.div
              initial={{ scale: 0.85, opacity: 0, y: 24 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="bg-slate-900/95 border border-white/10 rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              {/* Step content */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.18 }}
                >
                  <div
                    className="text-5xl mb-3 mx-auto w-20 h-20 rounded-2xl flex items-center justify-center"
                    style={{
                      background: `${STEPS[step].color}18`,
                      boxShadow: `0 0 40px ${STEPS[step].color}22, inset 0 0 24px ${STEPS[step].color}14`,
                      border: `1px solid ${STEPS[step].color}30`,
                    }}
                  >
                    {STEPS[step].icon}
                  </div>
                  <h3 className="text-white text-xl font-bold mb-2">{STEPS[step].title}</h3>
                  <p className="text-white/50 text-sm leading-relaxed mb-6">{STEPS[step].body}</p>
                </motion.div>
              </AnimatePresence>

              {/* Progress dots */}
              <div className="flex items-center justify-center gap-2 mb-5">
                {STEPS.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setStep(i)}
                    className={`h-1.5 rounded-full transition-all ${
                      i === step ? 'w-6 bg-cyan-400' : 'w-1.5 bg-white/15 hover:bg-white/30'
                    }`}
                    aria-label={`Step ${i + 1}`}
                  />
                ))}
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <button
                  onClick={close}
                  className="flex-1 py-2.5 rounded-xl text-white/40 hover:text-white/70 text-sm border border-white/10 hover:border-white/20 transition-all"
                >
                  {localStorage.getItem(SEEN_KEY) ? 'Close' : 'Skip'}
                </button>
                <button
                  onClick={next}
                  className="flex-[2] py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white font-bold text-sm hover:from-cyan-400 hover:to-fuchsia-400 transition-all active:scale-95 shadow-lg shadow-cyan-500/20"
                >
                  {step === STEPS.length - 1 ? 'Start Playing!' : 'Next'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
