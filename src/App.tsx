import { useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore';
import HexBoard from './components/HexBoard';
import PieceTray from './components/PieceTray';
import GameUI from './components/GameUI';
import GameOver from './components/GameOver';
import TournamentPanel from './components/TournamentPanel';
import Onboarding from './components/Onboarding';

export default function App() {
  const { initGame, restartGame } = useGameStore();
  const [showTournament, setShowTournament] = useState(false);

  useEffect(() => {
    initGame();
  }, []);

  const restart = () => {
    restartGame(); // wipes any saved run and starts fresh
    setShowTournament(false);
  };

  return (
    <div className="min-h-screen bg-[#020617] text-white font-sans selection:bg-cyan-500/20">
      {/* Ambient background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] rounded-full bg-cyan-500/5 blur-[120px]" />
        <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] rounded-full bg-fuchsia-500/5 blur-[100px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-violet-500/3 blur-[150px]" />
      </div>

      {/* Main layout */}
      <div className="relative z-10 flex flex-col items-center min-h-screen px-3 py-4">
        {/* Header */}
        <header className="w-full max-w-[600px] mx-auto text-center mb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={restart}
                className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center text-white/30 hover:text-white/50 hover:border-white/20 hover:rotate-180 transition-all duration-300 text-sm"
                title="Restart game"
                aria-label="Restart game"
              >
                ↻
              </button>
              <Onboarding />
            </div>
            <div>
              <h1 className="text-3xl font-black tracking-tight bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-violet-400 bg-clip-text text-transparent">
                HEXNOVA
              </h1>
              <p className="text-white/20 text-xs mt-0.5">Place hex pieces • Match 5+ • Build combos</p>
            </div>
            {/* Tournament button */}
            <button
              onClick={() => setShowTournament(true)}
              className="w-24 flex items-center justify-center gap-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-xs text-slate-300 hover:border-cyan-500/30 hover:text-cyan-400 transition-all"
            >
              <span>🏆</span>
              <span>Tourney</span>
            </button>
          </div>
        </header>

        {/* Game UI */}
        <GameUI />

        {/* Hex Board */}
        <HexBoard />

        {/* Piece Tray */}
        <div className="mt-3">
          <PieceTray />
        </div>

        {/* Game Over Modal (has built-in tournament button) */}
        <GameOver />

        {/* Tournament Panel (opened from header or mid-game) */}
        <TournamentPanel
          isOpen={showTournament}
          onClose={() => setShowTournament(false)}
        />
      </div>
    </div>
  );
}
