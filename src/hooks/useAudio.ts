import { useCallback, useRef } from 'react';
import { useGameStore } from '../store/gameStore';

// Safari exposes the constructor as webkitAudioContext
type WindowWithWebkitAudio = Window & { webkitAudioContext?: typeof AudioContext };
const w = window as WindowWithWebkitAudio;
const audioContext = new (w.webkitAudioContext ?? AudioContext)();

function playTone(frequency: number, duration: number, type: OscillatorType = 'sine', volume = 0.1) {
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, audioContext.currentTime);
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + duration);
}

export function useAudio() {
  const isMuted = useGameStore(s => s.isMuted);
  const lastPlace = useRef(0);
  const lastMatch = useRef(0);
  const lastCombo = useRef(0);

  const playPlace = useCallback(() => {
    if (isMuted) return;
    const now = Date.now();
    if (now - lastPlace.current < 50) return;
    lastPlace.current = now;
    playTone(440, 0.1, 'sine', 0.08);
    setTimeout(() => playTone(660, 0.08, 'sine', 0.06), 30);
  }, [isMuted]);

  const playMatch = useCallback((size: number) => {
    if (isMuted) return;
    const now = Date.now();
    if (now - lastMatch.current < 100) return;
    lastMatch.current = now;
    const base = 400 + size * 40;
    playTone(base, 0.15, 'triangle', 0.1);
    setTimeout(() => playTone(base * 1.25, 0.12, 'triangle', 0.08), 60);
    setTimeout(() => playTone(base * 1.5, 0.15, 'triangle', 0.06), 120);
  }, [isMuted]);

  const playCombo = useCallback((level: number) => {
    if (isMuted) return;
    const now = Date.now();
    if (now - lastCombo.current < 200) return;
    lastCombo.current = now;
    const base = 500 + level * 60;
    for (let i = 0; i < Math.min(level, 5); i++) {
      setTimeout(() => playTone(base * Math.pow(1.2, i), 0.1, 'square', 0.04), i * 80);
    }
  }, [isMuted]);

  const playGameOver = useCallback(() => {
    if (isMuted) return;
    playTone(400, 0.3, 'sawtooth', 0.06);
    setTimeout(() => playTone(300, 0.3, 'sawtooth', 0.06), 200);
    setTimeout(() => playTone(200, 0.5, 'sawtooth', 0.08), 400);
  }, [isMuted]);

  return { playPlace, playMatch, playCombo, playGameOver };
}
