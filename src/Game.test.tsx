import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, beforeEach } from 'vitest';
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

  it('shows lose screen and restart works', () => {
    useGameStore.setState({ game: createState(CONFIG, 'lost') });
    render(<App />);
    expect(screen.getByTestId('lost')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Заново/ }));
    expect(useGameStore.getState().game.phase).toBe('playing');
    expect(useGameStore.getState().game.slabs).toHaveLength(0);
  });
});
