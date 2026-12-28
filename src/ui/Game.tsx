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

function useCanvas(ref: React.RefObject<HTMLCanvasElement | null>, deps: unknown[]) {
  return useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawBoard(ctx, useGameStore.getState().game);
  }, deps);
}

function levelConfig(game: GameState): GameConfig {
  return { ...CONFIG, span: game.span };
}

function drawBoard(ctx: CanvasRenderingContext2D, game: GameState) {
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

  const drawSlab = (x: number, y: number, active: boolean) => {
    const w = cfg.slabWidth;
    const h = cfg.slabThickness;
    ctx.fillStyle = active ? '#ffe08a' : '#f2b34a';
    ctx.strokeStyle = '#8a5a12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();
  };
  left.forEach((slab, i) => {
    const p = tiltPoint({ x: slabX(cfg, 'left', i), y: slab.y });
    drawSlab(p.x, p.y, false);
  });
  right.forEach((slab, i) => {
    const p = tiltPoint({ x: slabX(cfg, 'right', i), y: slab.y });
    drawSlab(p.x, p.y, false);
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

  ctx.restore();
}

export default function Game() {
  const game = useGameStore((s) => s.game);
  const best = useGameStore((s) => s.best);
  const press = useGameStore((s) => s.press);
  const release = useGameStore((s) => s.release);
  const start = useGameStore((s) => s.start);
  const nextLevel = useGameStore((s) => s.nextLevel);
  const step = useGameStore((s) => s.step);
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const raf = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);
  useCanvas(canvasRef, [game]);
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

  const score = game.slabs.length * 10;
  const storedScore = useGameStore((s) => s.score);
  const result = storedScore > 0 ? storedScore : computeScore(game);
  const newRecord = useGameStore((s) => s.newRecord);
  const waveTop = 300 + game.waveY * 320;

  return (
    <div className="game-shell">
      <header className="hud">
        <div>
          <span className="label">Уровень</span>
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
      </header>

      <main
        ref={stageRef}
        className={`stage phase-${game.phase}${holding ? ' holding' : ''}`}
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
            </ul>
            <button type="button" className="primary" onClick={start}>
              Играть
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
          </div>
        )}

        {game.phase === 'won' && (
          <div className="overlay won" data-testid="won">
            <h2>Пролёт перекрыт!</h2>
            <p>Арка выдержала волну. Следующий пролёт длиннее, а груз — тяжелее.</p>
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
