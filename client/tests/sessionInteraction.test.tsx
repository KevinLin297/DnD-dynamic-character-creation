// @vitest-environment jsdom
import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { socket, type SessionSnapshot } from '../src/socket';
import SessionGame from '../src/pages/SessionGame';
import api from '../src/api';

vi.mock('../src/socket', async () => ({
  socket: Object.assign(new (await import('node:events')).EventEmitter(), { connected: true }),
}));
vi.mock('../src/api', () => ({ default: { post: vi.fn(), delete: vi.fn() } }));
// The sheet and the saved NPC library load independently of the live table.
vi.mock('../src/hooks/usePlayers', () => ({ usePlayerQuery: () => ({ refetch: vi.fn() }) }));
vi.mock('../src/hooks/useNpcs', () => ({ useNpcsQuery: () => ({ data: [] }) }));

const events = socket as unknown as EventEmitter;
const client = new QueryClient();
const game: SessionSnapshot = {
  sessionId: 'table', viewer: { role: 'player', characterId: 'a' }, characterIds: ['a'],
  encounter: {
    moveUsed: false, actionUsed: false, dmIcon: 'default', token: 'turn-1', round: 1, turn: 'a',
    players: [{ id: 'a', name: 'Rook', icon: 'default', hp: 5, cell: 0 }],
    enemies: [{ id: 'b', name: 'Wolf', disposition: 'enemy', icon: 'default', hp: 4, maxHp: 11, cell: 191 }],
  },
};

function snapshot(value: SessionSnapshot) {
  act(() => { events.emit('session:snapshot', value); });
}

function openTable(value = game) {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/session/table']}>
        <Routes>
          <Route path="/session/:sessionId" element={<SessionGame />} />
          <Route path="/session" element={<h1>Lobby</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  act(() => { events.emit('session:live', true); });
  snapshot(value);
}

afterEach(() => {
  cleanup();
  client.clear();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('sends a move to the selected square, then honors spent resources and the next turn', async () => {
  openTable();
  const square = (name: RegExp) => screen.getByLabelText(name);
  const move = () => {
    fireEvent.click(square(/^A1 .*Rook/));
    fireEvent.click(square(/^B1$/));
  };
  expect(screen.getByText('Move 1/1')).toBeTruthy();
  move();
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/sessions/table/encounter', {
    type: 'move', targetId: 'a', cell: 1, token: 'turn-1',
  }));
  await screen.findByText('Select a token to inspect or move it');
  const moved = { ...game.encounter, moveUsed: true, players: [{ ...game.encounter.players[0], cell: 1 }] };
  snapshot({ ...game, encounter: moved });
  expect(screen.getByText('Move 0/1')).toBeTruthy();
  fireEvent.click(square(/^B1 .*Rook/));
  fireEvent.click(square(/^C1$/));
  expect(screen.getByText(/View only/)).toBeTruthy();
  expect(screen.getByText('Action 1/1')).toBeTruthy();
  fireEvent.click(screen.getByText('Use action'));
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/api/sessions/table/encounter', {
    type: 'action', token: 'turn-1',
  }));
  snapshot({ ...game, encounter: { ...moved, actionUsed: true } });
  expect(screen.getByText('Action 0/1')).toBeTruthy();
  expect(screen.getByText('Use action').hasAttribute('disabled')).toBe(true);
  snapshot({ ...game, encounter: { ...moved, token: 'turn-2', turn: null, moveUsed: false } });
  expect(screen.queryByText('Use action')).toBeNull();
  expect(screen.queryByText('End my turn')).toBeNull();
  expect(api.post).toHaveBeenCalledTimes(2);
});

it.each(['dm', 'player'] as const)('confirms %s exit, calls the right endpoint and unsubscribes', async role => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  openTable(role === 'dm' ? { ...game, viewer: { role: 'dm', characterId: null } } : game);
  fireEvent.click(screen.getByText('Session'));
  const exit = screen.getByText(/and return to lobby/);
  fireEvent.click(exit);
  expect(confirm).toHaveBeenCalledOnce();
  expect(api.delete).not.toHaveBeenCalled();
  fireEvent.click(exit);
  await screen.findByText('Lobby');
  expect(api.delete).toHaveBeenCalledExactlyOnceWith(role === 'dm' ? '/api/sessions/table' : '/api/sessions/table/members/me');
  expect(events.listenerCount('session:snapshot')).toBe(0);
});

it('returns to the lobby when the server revokes membership while a panel is open', async () => {
  openTable();
  fireEvent.click(screen.getByText('Session'));
  act(() => { events.emit('session:error', 'table', 'Access lost', 403); });
  await screen.findByText('Lobby');
  expect(screen.queryByLabelText('Session table')).toBeNull();
  expect(api.delete).not.toHaveBeenCalled();
});
