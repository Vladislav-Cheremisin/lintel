import { useEffect, useRef, useState } from 'react';
import {
  CONFIG,
  curvePoints,
  slabX,
  countSlabs,
  archTilt,
  computeScore,
  type GameConfig,
  type GameState,
} from '../game/logic';
import { useGameStore } from '../game/store';
import {
  bubbleAlpha,
  crackAlpha,
  rippleProgress,
  type Effects,
} from '../game/effects';

function useCanvas(ref: React.RefObject<HTMLCanvasElement | null>, deps: unknown[]) {
  return useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = useGameStore.getState();
    drawBoard(ctx, s.game, s.effects);
  }, deps);
}

function levelConfig(game: GameState): GameConfig {
  return { ...CONFIG, span: game.span };
}

function drawBoard(ctx: CanvasRenderingContext2D, game: GameState, fx: Effects) {
  const cfg = levelConfig(game);
  const W = cfg.width;
  const H = cfg.height;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b1d33');
  sky.addColorStop(1, '#123a5c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#3a4a60';
  const pillarH = cfg.groundY - cfg.maxY + 40;
  ctx.fillRect(cfg.pillarX - 8, cfg.maxY, 16, pillarH);
  ctx.fillRect(cfg.pillarX + cfg.span - 8, cfg.maxY, 16, pillarH);

  const sway = game.sway;
  const arch = curvePoints(cfg, game);
  const tilt = archTilt(game, game.time);
  const pivotX = cfg.pillarX + cfg.span / 2;
  const pivotY = game.goal;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const tiltPoint = (p: { x: number; y: number }) => {
    const dx = p.x - pivotX;
    const dy = p.y - pivotY;
    return {
      x: pivotX + dx * cos - dy * sin,
      y: pivotY + dx * sin + dy * cos,
    };
  };
  const points = arch.map((p, i) => {
    const bowed = {
      x: p.x,
      y: p.y - Math.sin((i / Math.max(1, arch.length - 1)) * Math.PI) * sway * 4,
    };
    return tiltPoint(bowed);
  });
  const left = game.slabs.filter((s) => s.side === 'left');
  const right = game.slabs.filter((s) => s.side === 'right');
  const edgeLeftX = slabX(cfg, 'left', left.length);
  const edgeRightX = slabX(cfg, 'right', right.length);
  const activeX =
    game.activeSide === 'left'
      ? slabX(cfg, 'left', countSlabs(game, 'left'))
      : slabX(cfg, 'right', countSlabs(game, 'right'));

  ctx.strokeStyle = '#ffe08a';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(edgeLeftX, game.goal);
  ctx.lineTo(edgeRightX, game.goal);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(edgeLeftX, game.goal, 4, 0, Math.PI * 2);
  ctx.arc(edgeRightX, game.goal, 4, 0, Math.PI * 2);
  ctx.fill();

  if (points.length > 1) {
    ctx.strokeStyle = 'rgba(159,208,255,0.55)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }

  const drawSlab = (x: number, y: number, active: boolean, grey = false) => {
    const w = cfg.slabWidth;
    const h = cfg.slabThickness;
    const isGrey = grey || (active && game.onGrey);
    ctx.fillStyle = isGrey ? (active ? '#e2e8f0' : '#9aa7b8') : active ? '#ffe08a' : '#f2b34a';
    ctx.strokeStyle = isGrey ? '#4b5563' : '#8a5a12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();
  };
  left.forEach((slab, i) => {
    const p = tiltPoint({ x: slabX(cfg, 'left', i), y: slab.y });
    drawSlab(p.x, p.y, false, Boolean(slab.grey));
  });
  right.forEach((slab, i) => {
    const p = tiltPoint({ x: slabX(cfg, 'right', i), y: slab.y });
    drawSlab(p.x, p.y, false, Boolean(slab.grey));
  });
  if (game.activeSide) {
    const p = tiltPoint({ x: activeX, y: game.activeY });
    drawSlab(p.x, p.y, true);
  }

  if (game.cargo) {
    const sideSlabs = game.cargo.side === 'left' ? left : right;
    const idx = Math.min(sideSlabs.length - 1, Math.floor(game.cargo.offset * sideSlabs.length));
    const base = sideSlabs[Math.max(0, idx)];
    const anchor = tiltPoint({
      x: slabX(cfg, game.cargo.side, Math.max(0, idx)) + sway * 3,
      y: (base ? base.y : cfg.maxY) - 44,
    });
    const cx = anchor.x;
    const cy = anchor.y;
    ctx.fillStyle = '#d9e8ff';
    ctx.strokeStyle = '#4a6fa5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const ropeEnd = tiltPoint({
      x: slabX(cfg, game.cargo.side, Math.max(0, idx)) - sway * 2,
      y: (base ? base.y : cfg.maxY) - cfg.slabThickness / 2,
    });
    ctx.strokeStyle = 'rgba(217,232,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 11);
    ctx.lineTo(ropeEnd.x, ropeEnd.y);
    ctx.stroke();
  }

  if (game.storm) drawStorm(ctx, game);

  drawEffects(ctx, cfg, fx);

  ctx.restore();
}

function drawStorm(ctx: CanvasRenderingContext2D, game: GameState) {
  const wind = game.wind;
  const dir = Math.sign(wind) || 1;
  const strength = Math.min(1, Math.abs(wind) / 95);
  ctx.save();
  ctx.strokeStyle = `rgba(200,230,255,${0.2 + strength * 0.4})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i += 1) {
    const y = ((i * 67 + game.time * (90 + strength * 120) * dir) % 640 + 640) % 640;
    const x = ((i * 131 + game.time * (260 + strength * 260) * dir) % 360 + 360) % 360;
    const len = 16 + ((i * 13) % 20) + strength * 22;
    ctx.globalAlpha = 0.25 + 0.45 * strength;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * dir, y + 4 * dir);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEffects(ctx: CanvasRenderingContext2D, _cfg: GameConfig, fx: Effects) {
  for (const c of fx.crests) {
    const p = rippleProgress(c);
    ctx.strokeStyle = `rgba(127,215,245,${0.55 * (1 - p)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const r of fx.ripples) {
    const p = rippleProgress(r);
    ctx.strokeStyle = `rgba(255,224,138,${0.5 * (1 - p)})`;
    ctx.lineWidth = 2 + r.strength * 1.5;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const c of fx.cracks) {
    const alpha = crackAlpha(c);
    if (alpha <= 0) continue;
    const grow = Math.min(1, c.age / 0.12);
    const ex = c.x + Math.cos(c.angle) * c.length * grow;
    const ey = c.y + Math.sin(c.angle) * c.length * grow;
    const bend = (c.length * 0.25) * grow;
    const mx = (c.x + ex) / 2 + Math.cos(c.angle + Math.PI / 2) * bend;
    const my = (c.y + ey) / 2 + Math.sin(c.angle + Math.PI / 2) * bend;
    ctx.strokeStyle = `rgba(255,120,120,${alpha * 0.9})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(mx, my);
    ctx.lineTo(ex, ey);
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(c.angle + 0.9) * c.length * 0.4 * grow, my + Math.sin(c.angle + 0.9) * c.length * 0.4 * grow);
    ctx.stroke();
  }
  for (const b of fx.bubbles) {
    const a = bubbleAlpha(b);
    if (a <= 0) continue;
    ctx.strokeStyle = `rgba(210,240,255,${a * 0.85})`;
    ctx.fillStyle = `rgba(127,215,245,${a * 0.25})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (b.r > 3.5) {
      ctx.fillStyle = `rgba(255,255,255,${a * 0.7})`;
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export default function Game() {
  const game = useGameStore((s) => s.game);
  const best = useGameStore((s) => s.best);
  const press = useGameStore((s) => s.press);
  const release = useGameStore((s) => s.release);
  const start = useGameStore((s) => s.start);
  const startStorm = useGameStore((s) => s.startStorm);
  const nextLevel = useGameStore((s) => s.nextLevel);
  const step = useGameStore((s) => s.step);
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const raf = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);
  const effects = useGameStore((s) => s.effects);
  const soundOn = useGameStore((s) => s.soundOn);
  const toggleSound = useGameStore((s) => s.toggleSound);
  useCanvas(canvasRef, [game, effects]);
  const last = useRef<number>(0);

  useEffect(() => {
    if (game.phase !== 'playing' && hold.current) {
      if (hold.current.fallback !== null) window.clearTimeout(hold.current.fallback);
      hold.current = null;
      setHolding(false);
    }
  }, [game.phase]);

  useEffect(() => {
    if (game.phase !== 'playing') return;
    last.current = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last.current) / 1000);
      last.current = now;
      step(dt);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, [game.phase, step]);

  const hold = useRef<{
    pointerId: number;
    x: number;
    y: number;
    moved: boolean;
    touch: boolean;
    fallback: number | null;
  } | null>(null);

  const endHold = () => {
    const h = hold.current;
    if (!h) return;
    if (h.fallback !== null) window.clearTimeout(h.fallback);
    hold.current = null;
    setHolding(false);
    release();
  };

  const holdProps = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (hold.current) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // capture is unavailable for synthetic pointers
      }
      hold.current = {
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        touch: e.pointerType === 'touch',
        fallback: null,
      };
      setHolding(true);
      press();
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (!h || h.pointerId !== e.pointerId) return;
      if (
        Math.abs(e.clientX - h.x) > 18 ||
        Math.abs(e.clientY - h.y) > 18
      ) {
        h.moved = true;
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (h && h.pointerId !== e.pointerId) return;
      if (h?.touch && h.moved) {
        h.fallback = window.setTimeout(endHold, 60);
        return;
      }
      e.preventDefault();
      endHold();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (h && h.pointerId !== e.pointerId) return;
      endHold();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (h && h.pointerId !== e.pointerId) return;
      endHold();
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => e.preventDefault(),
  };

  const score = game.slabs.length * 10 + (game.storm ? game.slabs.filter((s) => s.grey).length * 15 : 0);
  const storedScore = useGameStore((s) => s.score);
  const result = storedScore > 0 ? storedScore : computeScore(game);
  const newRecord = useGameStore((s) => s.newRecord);
  const waveTop = 300 + game.waveY * 320;

  return (
    <div className="game-shell">
      <header className="hud">
        <div>
          <span className="label">{game.storm ? 'Шторм' : 'Уровень'}</span>
          <strong>{game.level}</strong>
        </div>
        <div>
          <span className="label">Очки</span>
          <strong data-testid="hud-score">{score}</strong>
        </div>
        <div>
          <span className="label">Рекорд</span>
          <strong>{best}</strong>
        </div>
        <div>
          <span className="label">Плиты</span>
          <strong>
            {game.slabs.length}/{CONFIG.slabsToWin}
          </strong>
        </div>
        <button
          type="button"
          className="sound-toggle"
          data-testid="sound-toggle"
          aria-label={soundOn ? 'Выключить звук' : 'Включить звук'}
          aria-pressed={soundOn}
          onClick={(e) => {
            e.stopPropagation();
            toggleSound();
          }}
        >
          {soundOn ? 'Звук: вкл' : 'Звук: выкл'}
        </button>
      </header>

      <main
        ref={stageRef}
        className={`stage phase-${game.phase}${holding ? ' holding' : ''}${game.storm ? ' storm' : ''}`}
        data-testid="stage"
        style={{ ['--wave' as string]: `${Math.round((game.waveY * 100)) / 100}` }}
        {...(game.phase === 'playing' ? holdProps : {})}
      >
        <canvas
          ref={canvasRef}
          className="board"
          width={CONFIG.width}
          height={CONFIG.height}
          aria-label="Арка из плит"
          role="img"
        />

        {game.phase === 'menu' && (
          <div className="overlay" data-testid="menu">
            <h1>Перемычка</h1>
            <p>
              Зажми и отпусти, чтобы опустить плиту. Строй плавный прогиб арки — при крутом
              изломе плиты не выдержат, и волна смоет пролёт.
            </p>
            <ul className="rules">
              <li>Зажатие — плита опускается.</li>
              <li>Отпускание — плита фиксируется.</li>
              <li>Собери {CONFIG.slabsToWin} плит без крутых изломов.</li>
              <li>Режим «Шторм»: ветер качает арку, серые плиты дают бонус.</li>
            </ul>
            <button type="button" className="primary" onClick={start}>
              Играть
            </button>
            <button type="button" className="secondary" data-testid="storm-start" onClick={startStorm}>
              Шторм
            </button>
          </div>
        )}

        {game.phase === 'lost' && (
          <div className="overlay lost" data-testid="lost">
            <h2>Обрушение!</h2>
            <p>Излом арки оказался слишком крутым — волна смыла конструкцию.</p>
            <p className="result">Очки: {result}</p>
            {newRecord && <p className="record">Новый рекорд!</p>}
            <p className="best">Рекорд: {best}</p>
            <button type="button" className="primary" onClick={start}>
              Заново
            </button>
            <button type="button" className="secondary" onClick={startStorm}>
              Шторм
            </button>
          </div>
        )}

        {game.phase === 'won' && (
          <div className="overlay won" data-testid="won">
            <h2>{game.storm ? 'Шторм пройден!' : 'Пролёт перекрыт!'}</h2>
            <p>
              {game.storm
                ? 'Арка выдержала ветер. Следующий шторм ещё злее.'
                : 'Арка выдержала волну. Следующий пролёт длиннее, а груз — тяжелее.'}
            </p>
            <p className="result">Очки: {result}</p>
            {newRecord && <p className="record">Новый рекорд!</p>}
            <p className="best">Рекорд: {best}</p>
            <button type="button" className="primary" onClick={nextLevel}>
              Дальше
            </button>
            <button type="button" className="secondary" onClick={start}>
              Ещё раз
            </button>
          </div>
        )}
      </main>

      <p className="hint" style={{ opacity: game.phase === 'playing' ? 1 : 0 }}>
        Зажми экран — плита идёт вниз. Отпусти — зафиксируется.
      </p>
      <div className="wave" data-testid="wave" style={{ top: `${waveTop}px` }} aria-hidden />
    </div>
  );
}
