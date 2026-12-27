import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import App from './App';
import { useGameStore } from './game/store';
import { createState, CONFIG } from './game/logic';

describe('App', () => {
  beforeEach(() => {
    useGameStore.setState({ game: createState(CONFIG, 'menu'), best: 0 });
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
    useGameStore.setState({ game: createState(CONFIG, 'lost') });
    render(<App />);
    expect(screen.getByTestId('lost')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Заново/ }));
    expect(useGameStore.getState().game.phase).toBe('playing');
    expect(useGameStore.getState().game.slabs).toHaveLength(0);
  });
});
