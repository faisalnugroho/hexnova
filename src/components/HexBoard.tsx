import { useRef, useEffect, useCallback } from 'react';
import { useGameStore } from '../store/gameStore';
import {
  hexToPixel, pixelToHex, hexKey,
  COLOR_MAP,
} from '../engine/types';
import { useAudio } from '../hooks/useAudio';

const PI = Math.PI;
const MAX_HEX_SIZE = 34;      // cap on mobile-ish widths
const MIN_HEX_SIZE = 11;      // floor for very small screens (<300px)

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
  const hexSizeRef = useRef(28);
  const particlesRef = useRef<{ x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size: number; ring: boolean }[]>([]);
  const shakeRef = useRef(0);

  const {
    board, selectedPiece, validPlacements,
    phase, combo, animationQueue,
    selectPiece, updateDrag, updateHover, placePiece,
  } = useGameStore();

  const { playPlace, playMatch, playCombo } = useAudio();

  // Spawn particles + floating score + screen shake on match
  useEffect(() => {
    if (animationQueue.length > 0) {
      const spawnParticles: typeof particlesRef.current = [];
      const totalCells = animationQueue.reduce((sum, g) => sum + g.cells.length, 0);

      for (const group of animationQueue) {
        const colorInfo = COLOR_MAP[group.color];
        for (const cell of group.cells) {
          const pos = hexToPixel(cell, hexSizeRef.current);
          // canvas-space position (canvas is centered in container, same size)
          const screenPos = { x: pos.x, y: pos.y };
          // burst particles
          const burst = Math.min(4 + group.cells.length, 12);
          for (let i = 0; i < burst; i++) {
            const angle = Math.random() * PI * 2;
            const speed = 1.5 + Math.random() * 3.5;
            spawnParticles.push({
              x: screenPos.x, y: screenPos.y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 1.5,
              life: 1, maxLife: 1,
              color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? colorInfo.glow : colorInfo.fill),
              size: 2 + Math.random() * 4,
              ring: false,
            });
          }
          // one expanding ring per group for punch
          if (cell === group.cells[0]) {
            spawnParticles.push({
              x: screenPos.x, y: screenPos.y,
              vx: 0, vy: 0,
              life: 1, maxLife: 1,
              color: colorInfo.glow,
              size: hexSizeRef.current,
              ring: true,
            });
          }
        }
      }

      particlesRef.current.push(...spawnParticles);
      shakeRef.current = Math.min(totalCells * 0.4, 6);

      // Audio
      if (totalCells >= 5) {
        playMatch(totalCells);
        if (combo > 1) playCombo(combo);

        // Floating score text at match centroid
        const firstGroup = animationQueue[0];
        let cq = 0, cr = 0;
        for (const c of firstGroup.cells) { cq += c.q; cr += c.r; }
        const centerCell = { q: cq / firstGroup.cells.length, r: cr / firstGroup.cells.length };
        const pos = hexToPixel(centerCell, hexSizeRef.current);
        const screenPos = { x: pos.x + (canvasRef.current?.getBoundingClientRect().width ?? 0) / 2, y: pos.y + (canvasRef.current?.getBoundingClientRect().height ?? 0) / 2 };
        {
          const state = useGameStore.getState();
          state.addFloatingText({
            id: `score-${Date.now()}`,
            x: screenPos.x,
            y: screenPos.y,
            text: `+${totalCells * 10}`,
            color: COLOR_MAP[firstGroup.color].glow,
          });
          if (combo >= 2) {
            state.addFloatingText({
              id: `combo-${Date.now()}`,
              x: screenPos.x,
              y: screenPos.y - 28,
              text: `COMBO ×${combo}!`,
              color: '#fde047',
            });
          }
        }
      }

      // Clear animation queue after particles spawn, then unlock the game
      setTimeout(() => {
        useGameStore.setState({ animationQueue: [] });
        useGameStore.getState().finishAnimation();
      }, 400);
    }
  }, [animationQueue.length]);

  useEffect(() => {
    if (phase === 'gameover') return;
    const t = setTimeout(() => useGameStore.getState().checkGameOver(), 500);
    return () => clearTimeout(t);
  }, [phase, board]);

  // Main render loop — stable self-scheduling frame function (not a hook dep)
  const drawRef = useRef<(ts: number) => void>(() => {});

  useEffect(() => {
    drawRef.current = (ts: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

    timeRef.current = ts * 0.001;
    const t = timeRef.current;

    const dpr = window.devicePixelRatio || 1;
    const cw = container.clientWidth;
    const ch = container.clientHeight;

    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
    }

    // Auto-fit so NO cell is clipped.
    // Flat-top axial, radius R: board width = (3R + √3)*S, height = (2√3·R + 2)*S
    // (hex half-width = √3/2·S from vertices at ±30°, half-height = S from vertex at 90°)
    const R = useGameStore.getState().board.radius;
    const fitW = cw / (3 * R + Math.sqrt(3));
    const fitH = ch / (2 * Math.sqrt(3) * R + 2);
    const fitted = Math.min(fitW, fitH, MAX_HEX_SIZE);
    hexSizeRef.current = Math.max(MIN_HEX_SIZE, fitted);

    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const cx = cw / 2;
    const cy = ch / 2;

    // Screen shake decay
    let shakeX = 0, shakeY = 0;
    if (shakeRef.current > 0.05) {
      shakeX = (Math.random() - 0.5) * shakeRef.current;
      shakeY = (Math.random() - 0.5) * shakeRef.current;
      shakeRef.current *= 0.88;
    }

    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);

    const state = useGameStore.getState();
    const currentBoard = state.board;
    const currentSelected = state.selectedPiece;
    const currentDrag = state.dragPosition;
    const currentValid = state.validPlacements;
    const currentHover = state.hoveredHex;
    const currentAnim = state.animationQueue;
    const previewGroups = state.previewGroups;
    const nearMiss = state.nearMissGroups;

    const S = hexSizeRef.current;

    // Set of cells that WOULD clear if dropped here (reward preview)
    const previewSet = new Set<string>();
    for (const g of previewGroups) {
      for (const c of g.cells) previewSet.add(hexKey(c.q, c.r));
    }

    // Near-miss cells (3-4 sized groups in selected color)
    const nearMissSet = new Set<string>();
    for (const g of nearMiss) {
      for (const c of g.cells) nearMissSet.add(hexKey(c.q, c.r));
    }

    // Animation cells (matched, being cleared)
    const animSet = new Set<string>();
    for (const g of currentAnim) {
      for (const c of g.cells) animSet.add(hexKey(c.q, c.r));
    }

    // Where would the piece land if dropped now
    let ghostCells: { q: number; r: number }[] = [];
    let ghostColor: string | null = null;
    let ghostValid = false;
    if (currentSelected && currentDrag) {
      const gx = currentDrag.x - cx;
      const gy = currentDrag.y - cy;
      const targetHex = pixelToHex(gx, gy, S);
      const dq = targetHex.q - currentSelected.origin.q;
      const dr = targetHex.r - currentSelected.origin.r;
      ghostColor = currentSelected.color;
      ghostCells = currentSelected.cells.map(cell => ({ q: cell.q + dq, r: cell.r + dr }));
      ghostValid = currentValid.some(v => v.q === targetHex.q && v.r === targetHex.r);
    }

    // Draw board cells
    for (const [, cell] of currentBoard.cells) {
      const pos = hexToPixel(cell, S);
      const key = hexKey(cell.q, cell.r);
      const isMatched = animSet.has(key);
      const inPreview = previewSet.has(key);
      const inNearMiss = nearMissSet.has(key);
      const isHover = currentHover?.q === cell.q && currentHover?.r === cell.r;
      const isValid = currentValid.some(v => v.q === cell.q && v.r === cell.r);

      drawHexPath(ctx, pos.x, pos.y, S - 1);

      if (cell.color) {
        const ci = COLOR_MAP[cell.color];

        if (isMatched) {
          // cleared flash: white-hot shrink
          ctx.save();
          const flash = 0.5 + 0.5 * Math.sin(t * 20);
          const g2 = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, S);
          g2.addColorStop(0, '#ffffff');
          g2.addColorStop(0.6, ci.glow);
          g2.addColorStop(1, ci.fill);
          ctx.fillStyle = g2;
          ctx.globalAlpha = flash;
          ctx.fill();
          ctx.restore();
        } else {
          // base fill with subtle inner shading
          const glow = ctx.createRadialGradient(
            pos.x - S * 0.2, pos.y - S * 0.25, S * 0.1,
            pos.x, pos.y, S,
          );
          glow.addColorStop(0, ci.light);
          glow.addColorStop(0.55, ci.fill);
          glow.addColorStop(1, ci.fill);
          ctx.fillStyle = glow;
          ctx.fill();

          // top-light edge for a chunky 3D feel
          ctx.strokeStyle = ci.glow;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.globalAlpha = 1;

          // reward preview: this cell would clear — white pulse overlay
          if (inPreview) {
            const pulse = 0.35 + 0.25 * Math.sin(t * 6);
            ctx.fillStyle = `rgba(255,255,255,${pulse})`;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // near-miss hint: soft breathing outline
          if (inNearMiss && !inPreview) {
            const breathe = 0.25 + 0.2 * Math.sin(t * 3 + (cell.q + cell.r) * 0.7);
            drawHexPath(ctx, pos.x, pos.y, S - 3);
            ctx.strokeStyle = `rgba(253,224,71,${breathe})`;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      } else {
        // Empty cell
        const base = '#0d1526';
        ctx.fillStyle = base;
        ctx.fill();
        ctx.strokeStyle = '#1c2a44';
        ctx.lineWidth = 1;
        ctx.stroke();

        // subtle inner dot for depth
        ctx.fillStyle = 'rgba(148,163,184,0.06)';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, S * 0.12, 0, PI * 2);
        ctx.fill();

        // Valid placement highlight
        if (isValid) {
          const isHoverValid = isHover && ghostValid;
          ctx.fillStyle = isHoverValid
            ? 'rgba(103,232,249,0.30)'
            : 'rgba(103,232,249,0.10)';
          drawHexPath(ctx, pos.x, pos.y, S - 2);
          ctx.fill();

          ctx.strokeStyle = isHoverValid ? 'rgba(103,232,249,0.7)' : 'rgba(103,232,249,0.25)';
          ctx.lineWidth = isHoverValid ? 2 : 1;
          ctx.stroke();
        }
      }
    }

    // Draw ghost piece (follows cursor while dragging)
    if (ghostCells.length > 0 && ghostColor) {
      const ci = COLOR_MAP[ghostColor as keyof typeof COLOR_MAP];
      for (const gc of ghostCells) {
        const pos = hexToPixel(gc, S);
        drawHexPath(ctx, pos.x, pos.y, S - 2);
        const g3 = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, S);
        g3.addColorStop(0, ci.light);
        g3.addColorStop(0.5, ci.fill);
        g3.addColorStop(1, ci.fill);
        ctx.fillStyle = g3;
        ctx.globalAlpha = ghostValid ? 0.9 : 0.35;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = ghostValid ? ci.glow : 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Draw particles
    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
      const p = particlesRef.current[i];
      p.life -= p.ring ? 0.03 : 0.025;

      if (p.life <= 0) {
        particlesRef.current.splice(i, 1);
        continue;
      }

      if (p.ring) {
        // expanding shockwave ring
        const prog = 1 - p.life;
        const r = p.size + prog * 90;
        ctx.globalAlpha = p.life * 0.5;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * p.life;
        ctx.beginPath();
        ctx.arc(p.x - cx, p.y - cy, r, 0, PI * 2);
        ctx.stroke();
      } else {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.1; // gravity
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x - cx, p.y - cy, p.size * p.life, 0, PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.restore();

      animFrameRef.current = requestAnimationFrame(ts => drawRef.current(ts));
    };

    animFrameRef.current = requestAnimationFrame(ts => drawRef.current(ts));
    return () => cancelAnimationFrame(animFrameRef.current);
  }, []);

  // Handle mouse/touch events
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (phase !== 'playing' || !selectedPiece) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    // Start dragging immediately from the touch point
    const rect = canvas.getBoundingClientRect();
    updateDrag(e.clientX, e.clientY, rect);
  }, [phase, selectedPiece, updateDrag]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (phase !== 'playing' || !selectedPiece) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    updateDrag(e.clientX, e.clientY, rect);

    const gx = e.clientX - rect.left - rect.width / 2;
    const gy = e.clientY - rect.top - rect.height / 2;
    const hex = pixelToHex(gx, gy, hexSizeRef.current);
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
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* pointer already released */ }

    const rect = canvas.getBoundingClientRect();
    const gx = e.clientX - rect.left - rect.width / 2;
    const gy = e.clientY - rect.top - rect.height / 2;
    const hex = pixelToHex(gx, gy, hexSizeRef.current);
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
      className="w-full aspect-square max-w-[600px] mx-auto relative overflow-hidden rounded-2xl border border-white/5 bg-[#070d1a] shadow-[inset_0_0_80px_rgba(2,6,23,0.8)]"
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
