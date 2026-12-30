import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import App from './App';
import { useGameStore } from './game/store';
import { createState, CONFIG } from './game/logic';

describe('App', () => {
  beforeEach(() => {
    useGameStore.setState({ game: createState(CONFIG, 'menu'), best: 0, score: 0, newRecord: false });
  });

  it('shows menu with rules and starts game', () => {
    render(<App />);
    expect(screen.getByText('Перемычка')).toBeTruthy();
    expect(screen.getByText(/Зажатие/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    expect(useGameStore.getState().game.phase).toBe('playing');
  });

  it('press and release on stage adds a slab', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    const stage = screen.getByTestId('stage');
    fireEvent.pointerDown(stage, { pointerId: 1 });
    expect(useGameStore.getState().game.activeSide).not.toBeNull();
    fireEvent.pointerUp(stage, { pointerId: 1 });
    expect(useGameStore.getState().game.slabs).toHaveLength(1);
  });

  it('keeps hold across a drag-like touch up and releases on timeout', () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
      const stage = screen.getByTestId('stage');
      fireEvent.pointerDown(stage, { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 200 });
      fireEvent.pointerMove(stage, { pointerId: 2, pointerType: 'touch', clientX: 140, clientY: 230 });
      fireEvent.pointerUp(stage, { pointerId: 2, pointerType: 'touch', clientX: 140, clientY: 230 });
      expect(useGameStore.getState().game.activeSide).not.toBeNull();
      vi.advanceTimersByTime(80);
      expect(useGameStore.getState().game.activeSide).toBeNull();
      expect(useGameStore.getState().game.slabs).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('toggles holding class while pressing the stage', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    const stage = screen.getByTestId('stage');
    fireEvent.pointerDown(stage, { pointerId: 3 });
    expect(stage.className).toContain('holding');
    fireEvent.pointerUp(stage, { pointerId: 3 });
    expect(stage.className).not.toContain('holding');
  });

  it('ignores a second pointer while already holding', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    const stage = screen.getByTestId('stage');
    fireEvent.pointerDown(stage, { pointerId: 4 });
    const y = useGameStore.getState().game.activeY;
    fireEvent.pointerDown(stage, { pointerId: 5 });
    expect(useGameStore.getState().game.activeY).toBe(y);
    fireEvent.pointerUp(stage, { pointerId: 5 });
    expect(useGameStore.getState().game.activeSide).not.toBeNull();
    fireEvent.pointerUp(stage, { pointerId: 4 });
    expect(useGameStore.getState().game.activeSide).toBeNull();
  });

  it('starts with generated level and can advance after win', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    const g = useGameStore.getState().game;
    expect(g.level).toBe(1);
    expect(g.cargo).not.toBeNull();
    expect(useGameStore.getState().level).toBe(1);
    act(() => {
      useGameStore.setState({ game: { ...g, phase: 'won' } });
    });
    fireEvent.click(screen.getByRole('button', { name: /Дальше/ }));
    const next = useGameStore.getState().game;
    expect(next.level).toBe(2);
    expect(next.phase).toBe('playing');
    expect(next.span).toBeGreaterThan(g.span);
  });

  it('shows lose screen and restart works', () => {
    useGameStore.setState({ game: createState(CONFIG, 'lost'), score: 0, newRecord: false });
    render(<App />);
    expect(screen.getByTestId('lost')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Заново/ }));
    expect(useGameStore.getState().game.phase).toBe('playing');
    expect(useGameStore.getState().game.slabs).toHaveLength(0);
  });

  it('accounts score on collapse and shows result on lose screen', () => {
    localStorage.clear();
    useGameStore.setState({ best: 0, newRecord: false });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    useGameStore.getState().press();
    const g = useGameStore.getState().game;
    useGameStore.setState({ game: { ...g, activeY: CONFIG.maxY - 50 } });
    act(() => {
      useGameStore.getState().release();
    });
    const state = useGameStore.getState();
    expect(state.game.phase).toBe('lost');
    expect(state.score).toBeGreaterThan(0);
    expect(state.newRecord).toBe(true);
    expect(state.best).toBe(state.score);
    expect(localStorage.getItem('lintel-best')).toBe(String(state.score));
    expect(screen.getByText(`Очки: ${state.score}`)).toBeTruthy();
    expect(screen.getByText(/Новый рекорд/)).toBeTruthy();
    expect(screen.getByText(`Рекорд: ${state.score}`)).toBeTruthy();
  });

  it('shows score and best on win screen', () => {
    const g = { ...createState(CONFIG, 'won'), slabs: [{ side: 'left' as const, y: 400 }] };
    useGameStore.setState({ game: g, score: 25, newRecord: true, best: 25 });
    render(<App />);
    expect(screen.getByTestId('won')).toBeTruthy();
    expect(screen.getByText('Очки: 25')).toBeTruthy();
    expect(screen.getByText(/Новый рекорд/)).toBeTruthy();
    expect(screen.getByText(/Рекорд: 25/)).toBeTruthy();
  });

  it('starts storm mode from menu and shows storm hud', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('storm-start'));
    const state = useGameStore.getState();
    expect(state.game.storm).toBe(true);
    expect(state.game.phase).toBe('playing');
    expect(state.stormMode).toBe(true);
    expect(screen.getByTestId('stage').className).toContain('storm');
    expect(screen.getByText('Шторм')).toBeTruthy();
  });

  it('toggles sound from hud and spawns effects on release', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Играть/ }));
    const toggle = screen.getByTestId('sound-toggle');
    const before = useGameStore.getState().soundOn;
    fireEvent.click(toggle);
    expect(useGameStore.getState().soundOn).toBe(!before);
    const stage = screen.getByTestId('stage');
    fireEvent.pointerDown(stage, { pointerId: 7 });
    expect(useGameStore.getState().effects.ripples.length).toBeGreaterThan(0);
    fireEvent.pointerUp(stage, { pointerId: 7 });
    expect(useGameStore.getState().effects.bubbles.length).toBeGreaterThan(0);
  });
});
