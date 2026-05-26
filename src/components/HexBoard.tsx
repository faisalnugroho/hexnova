import { useRef, useEffect, useCallback } from 'react';
import { useGameStore } from '../store/gameStore';
import {
  hexToPixel, pixelToHex, hexKey,
  COLOR_MAP,
} from '../engine/types';
import { useAudio } from '../hooks/useAudio';

const HEX_SIZE = 32;
const PI = Math.PI;

function drawHexPath(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = PI / 180 * (60 * i - 30); // flat-top
    const px = x + size * Math.cos(angle);
    const py = y + size * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export default function HexBoard() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef(0);
  const timeRef = useRef(0);
  const particlesRef = useRef<{ x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }[]>([]);

  const {
    board, selectedPiece, validPlacements,
    phase, combo, animationQueue,
    selectPiece, updateDrag, updateHover, placePiece,
  } = useGameStore();

  const { playPlace, playMatch, playCombo } = useAudio();

  // Spawn particles on match
  useEffect(() => {
    if (animationQueue.length > 0) {
      const spawnParticles: { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }[] = [];
      const totalCells = animationQueue.reduce((sum, g) => sum + g.cells.length, 0);

      for (const group of animationQueue) {
        const colorInfo = COLOR_MAP[group.color];
        for (const cell of group.cells) {
          const pos = hexToPixel(cell, HEX_SIZE);
          const screenPos = getScreenPos(canvasRef.current, pos.x, pos.y);
          if (!screenPos) continue;
          for (let i = 0; i < 5; i++) {
            spawnParticles.push({
              x: screenPos.x,
              y: screenPos.y,
              vx: (Math.random() - 0.5) * 6,
              vy: (Math.random() - 0.5) * 6 - 2,
              life: 1,
              color: i % 2 === 0 ? colorInfo.glow : colorInfo.fill,
              size: 3 + Math.random() * 4,
            });
          }
        }
      }

      particlesRef.current.push(...spawnParticles);

      // Audio
      if (totalCells >= 5) {
        playMatch(totalCells);
        if (combo > 1) playCombo(combo);

        // Add floating score text to store
        const centerCell = animationQueue[0].cells[Math.floor(animationQueue[0].cells.length / 2)];
        const pos = hexToPixel(centerCell, HEX_SIZE);
        const screenPos = getScreenPos(canvasRef.current, pos.x, pos.y);
        if (screenPos) {
          const state = useGameStore.getState();
          state.addFloatingText({
            id: `score-${Date.now()}`,
            x: screenPos.x,
            y: screenPos.y,
            text: `+${totalCells * 10}`,
            color: COLOR_MAP[animationQueue[0].color].glow,
          });
        }
      }

      // Clear animation queue after particles spawn
      setTimeout(() => {
        useGameStore.setState({ animationQueue: [] });
        // Check game over after animation
        setTimeout(() => useGameStore.getState().checkGameOver(), 300);
      }, 400);
    }
  }, [animationQueue.length]);

  function getScreenPos(canvas: HTMLCanvasElement | null, gx: number, gy: number) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cw = rect.width;
    const ch = rect.height;
    const cx = cw / 2 + gx;
    const cy = ch / 2 + gy;
    if (cx < 0 || cx > cw || cy < 0 || cy > ch) return null;
    return { x: cx, y: cy };
  }

  // Main render loop
  const draw = useCallback((ts: number) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    timeRef.current = ts * 0.001;

    const dpr = window.devicePixelRatio || 1;
    const cw = container.clientWidth;
    const ch = container.clientHeight;

    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
    }

    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const cx = cw / 2;
    const cy = ch / 2;

    ctx.save();
    ctx.translate(cx, cy);

    const state = useGameStore.getState();
    const currentBoard = state.board;
    const currentSelected = state.selectedPiece;
    const currentDrag = state.dragPosition;
    const currentValid = state.validPlacements;
    const currentHover = state.hoveredHex;
    const currentAnim = state.animationQueue;

    // Draw board cells
    for (const [, cell] of currentBoard.cells) {
      const pos = hexToPixel(cell, HEX_SIZE);
      const hk = hexKey(cell.q, cell.r);
      void hk; // referenced for clarity

      // Is this cell being animated (matched)?
      const isMatched = currentAnim.some(g =>
        g.cells.some(c => c.q === cell.q && c.r === cell.r)
      );

      // Hex fill
      drawHexPath(ctx, pos.x, pos.y, HEX_SIZE - 1);

      if (cell.color) {
        const ci = COLOR_MAP[cell.color];
        const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, HEX_SIZE);
        glow.addColorStop(0, isMatched ? '#ffffff' : ci.light);
        glow.addColorStop(0.6, isMatched ? ci.glow : ci.fill);
        glow.addColorStop(1, ci.fill);
        ctx.fillStyle = glow;
        ctx.fill();

        // Glow ring
        ctx.strokeStyle = isMatched ? 'rgba(255,255,255,0.6)' : `${ci.glow}44`;
        ctx.lineWidth = isMatched ? 3 : 1;
        ctx.stroke();
      } else {
        // Empty cell
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Valid placement highlight
        const isValid = currentValid.some(v => v.q === cell.q && v.r === cell.r);
        const isHover = currentHover?.q === cell.q && currentHover?.r === cell.r;

        if (isValid) {
          ctx.fillStyle = isHover ? 'rgba(6,182,212,0.25)' : 'rgba(6,182,212,0.08)';
          drawHexPath(ctx, pos.x, pos.y, HEX_SIZE - 2);
          ctx.fill();

          ctx.strokeStyle = isHover ? 'rgba(6,182,212,0.5)' : 'rgba(6,182,212,0.2)';
          ctx.lineWidth = isHover ? 2 : 1;
          ctx.stroke();
        }
      }
    }

    // Draw dragged piece preview
    if (currentSelected && currentDrag) {
      const gx = currentDrag.x - cx;
      const gy = currentDrag.y - cy;
      const targetHex = pixelToHex(gx, gy, HEX_SIZE);

      const dq = targetHex.q - currentSelected.origin.q;
      const dr = targetHex.r - currentSelected.origin.r;

      for (const cell of currentSelected.cells) {
        const q = cell.q + dq;
        const r = cell.r + dr;
        const pos = hexToPixel({ q, r }, HEX_SIZE);
        drawHexPath(ctx, pos.x, pos.y, HEX_SIZE - 2);

        const ci = COLOR_MAP[currentSelected.color];
        const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, HEX_SIZE);
        glow.addColorStop(0, ci.light);
        glow.addColorStop(0.5, ci.fill);
        glow.addColorStop(1, ci.fill);
        ctx.fillStyle = glow;
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.strokeStyle = ci.glow;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Draw particles
    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
      const p = particlesRef.current[i];
      p.life -= 0.025;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.1; // gravity

      if (p.life <= 0) {
        particlesRef.current.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cx, p.y - cy, p.size * p.life, 0, PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    animFrameRef.current = requestAnimationFrame(draw);
  }, []);

  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [draw]);

  // Handle mouse/touch events
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (phase !== 'playing' || !selectedPiece) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
  }, [phase, selectedPiece]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (phase !== 'playing' || !selectedPiece) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    updateDrag(e.clientX, e.clientY, rect);

    const gx = e.clientX - rect.left - rect.width / 2;
    const gy = e.clientY - rect.top - rect.height / 2;
    const hex = pixelToHex(gx, gy, HEX_SIZE);
    const hk = hexKey(hex.q, hex.r);
    if (board.cells.has(hk)) {
      updateHover(hex);
    } else {
      updateHover(null);
    }
  }, [phase, selectedPiece, board.cells, updateDrag, updateHover]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (phase !== 'playing' || !selectedPiece) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.releasePointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const gx = e.clientX - rect.left - rect.width / 2;
    const gy = e.clientY - rect.top - rect.height / 2;
    const hex = pixelToHex(gx, gy, HEX_SIZE);
    const hk = hexKey(hex.q, hex.r);

    if (board.cells.has(hk)) {
      const valid = validPlacements.some(v => v.q === hex.q && v.r === hex.r);
      if (valid) {
        playPlace();
        placePiece(selectedPiece, hex);
        return;
      }
    }
    selectPiece(null);
  }, [phase, selectedPiece, board.cells, validPlacements, placePiece, selectPiece, playPlace]);

  return (
    <div
      ref={containerRef}
      className="w-full aspect-square max-w-[600px] mx-auto relative overflow-hidden rounded-2xl"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      />
    </div>
  );
}
