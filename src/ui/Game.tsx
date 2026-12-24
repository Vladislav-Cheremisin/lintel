import { useEffect, useRef } from 'react';
import { CONFIG, curvePoints, slabX, countSlabs, type GameState, type Slab } from '../game/logic';
import { useGameStore } from '../game/store';

function SlabRect({ slab, index }: { slab: Slab; index: number }) {
  const x = slabX(CONFIG, slab.side, index);
  const w = CONFIG.slabWidth;
  const h = CONFIG.slabThickness;
  return <rect className="slab" x={x - w / 2} y={slab.y - h / 2} width={w} height={h} rx={4} />;
}

function Board({ game }: { game: GameState }) {
  const points = curvePoints(CONFIG, game)
    .map((p) => `${p.x},${p.y}`)
    .join(' ');
  const left = game.slabs.filter((s) => s.side === 'left');
  const right = game.slabs.filter((s) => s.side === 'right');
  const edgeLeftX = slabX(CONFIG, 'left', left.length);
  const edgeRightX = slabX(CONFIG, 'right', right.length);
  const activeX =
    game.activeSide === 'left'
      ? slabX(CONFIG, 'left', countSlabs(game, 'left'))
      : slabX(CONFIG, 'right', countSlabs(game, 'right'));

  return (
    <svg
      className="board"
      viewBox={`0 0 ${CONFIG.width} ${CONFIG.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Арка из плит"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1d33" />
          <stop offset="100%" stopColor="#123a5c" />
        </linearGradient>
        <linearGradient id="curve" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#3ddc97" />
          <stop offset="50%" stopColor="#f0c05a" />
          <stop offset="100%" stopColor="#ff6b6b" />
        </linearGradient>
      </defs>
      <rect width={CONFIG.width} height={CONFIG.height} fill="url(#sky)" />
      <g className="pillars">
        <rect x={CONFIG.pillarX - 8} y={CONFIG.maxY} width={16} height={CONFIG.groundY - CONFIG.maxY + 40} rx={4} />
        <rect
          x={CONFIG.pillarX + CONFIG.span - 8}
          y={CONFIG.maxY}
          width={16}
          height={CONFIG.groundY - CONFIG.maxY + 40}
          rx={4}
        />
      </g>
      <g className="guide">
        <line x1={edgeLeftX} y1={game.goal} x2={edgeRightX} y2={game.goal} stroke="url(#curve)" />
        <circle cx={edgeLeftX} cy={game.goal} r={4} />
        <circle cx={edgeRightX} cy={game.goal} r={4} />
      </g>
      <polyline className="deck" points={points} />
      {left.map((slab, i) => (
        <SlabRect key={`l${i}`} slab={slab} index={i} />
      ))}
      {right.map((slab, i) => (
        <SlabRect key={`r${i}`} slab={slab} index={i} />
      ))}
      {game.activeSide && (
        <rect
          className="slab active"
          x={activeX - CONFIG.slabWidth / 2}
          y={game.activeY - CONFIG.slabThickness / 2}
          width={CONFIG.slabWidth}
          height={CONFIG.slabThickness}
          rx={4}
        />
      )}
      <circle className="carry" cx={activeX} cy={game.activeSide ? game.activeY - 18 : -100} r={11} />
    </svg>
  );
}

export default function Game() {
  const game = useGameStore((s) => s.game);
  const best = useGameStore((s) => s.best);
  const start = useGameStore((s) => s.start);
  const press = useGameStore((s) => s.press);
  const release = useGameStore((s) => s.release);
  const step = useGameStore((s) => s.step);
  const stageRef = useRef<HTMLElement | null>(null);
  const raf = useRef<number | null>(null);
  const last = useRef<number>(0);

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

  const holdProps = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      press();
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      release();
    },
    onPointerCancel: () => release(),
    onPointerLeave: () => release(),
  };

  const score = game.slabs.length * 10;
  const waveTop = 300 + game.waveY * 320;

  return (
    <div className="game-shell">
      <header className="hud">
        <div>
          <span className="label">Очки</span>
          <strong>{score}</strong>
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
        className={`stage phase-${game.phase}`}
        data-testid="stage"
        style={{ ['--wave' as string]: `${Math.round((game.waveY * 100)) / 100}` }}
        {...(game.phase === 'playing' ? holdProps : {})}
      >
        <Board game={game} />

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
            <p className="result">Очки: {score}</p>
            <button type="button" className="primary" onClick={start}>
              Заново
            </button>
          </div>
        )}

        {game.phase === 'won' && (
          <div className="overlay won" data-testid="won">
            <h2>Пролёт перекрыт!</h2>
            <p>Арка выдержала волну.</p>
            <p className="result">Очки: {score}</p>
            <button type="button" className="primary" onClick={start}>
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
