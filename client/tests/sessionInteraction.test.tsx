// @vitest-environment jsdom
import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { socket, type SessionSnapshot } from '../src/socket';
import { createEmptyPlayer } from '../src/components/player_info';
import EncounterNpcSheet from '../src/session/EncounterNpcSheet';
import DeathSaves from '../src/components/DeathSaves';
import SessionGame from '../src/pages/SessionGame';
import api from '../src/api';

vi.mock('../src/socket', async () => ({
  socket: Object.assign(new (await import('node:events')).EventEmitter(), { connected: true }),
}));
vi.mock('../src/api', () => ({ default: { post: vi.fn(), delete: vi.fn() } }));
// The sheet and the saved NPC library load independently of the live table.
vi.mock('../src/hooks/usePlayers', () => ({ usePlayerQuery: () => ({ refetch: vi.fn() }) }));
vi.mock('../src/hooks/useNpcs', () => ({ useNpcsQuery: () => ({ data: [] }), useNpcQuery: () => ({}) }));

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
  await screen.findByText('Select a token');
  const moved = { ...game.encounter, moveUsed: true, players: [{ ...game.encounter.players[0], cell: 1 }] };
  snapshot({ ...game, encounter: moved });
  expect(screen.getByText('Move 0/1')).toBeTruthy();
  fireEvent.click(square(/^B1 .*Rook/));
  fireEvent.click(square(/^C1$/));
  expect(screen.getByText(/View only/)).toBeTruthy();
  fireEvent.click(screen.getByText('Use action'));
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/api/sessions/table/encounter', {
    type: 'action', token: 'turn-1',
  }));
  snapshot({ ...game, encounter: { ...moved, actionUsed: true } });
  expect(screen.getByText('Action 0/1')).toBeTruthy();
  expect(screen.queryByText('Use action')).toBeNull();
  snapshot({ ...game, encounter: { ...moved, token: 'turn-2', turn: null, moveUsed: false } });
  expect(screen.queryByText('Use action')).toBeNull();
  expect(screen.queryByText('End turn')).toBeNull();
  expect(api.post).toHaveBeenCalledTimes(2);
});

it.each(['dm', 'player'] as const)('confirms %s exit, calls the right endpoint and unsubscribes', async role => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  openTable(role === 'dm' ? { ...game, viewer: { role: 'dm', characterId: null } } : game);
  fireEvent.click(screen.getByText('Session'));
  const exit = screen.getByText(role === 'dm' ? 'End session' : 'Leave session');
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

it('uses the active NPC and selected attack to roll against the current temperament', async () => {
  const table = structuredClone(game);
  table.viewer = {role:'dm',characterId:null};
  table.encounter.turn = null;
  table.encounter.npcTurn = 'b';
  const wolf = table.encounter.enemies[0];
  table.encounter.enemies.push({...wolf,id:'c',cell:190,name:'Scout',disposition:'neutral'});
  vi.mocked(api.post).mockResolvedValueOnce({data:{amount:7}});
  const sheet = () => <QueryClientProvider client={client}><EncounterNpcSheet game={table} npc={wolf} /></QueryClientProvider>;
  const {rerender} = render(sheet());
  const select = screen.getByLabelText('Damage target');
  fireEvent.change(select, {target:{value:'c'}});
  expect(select.getAttribute('data-disposition')).toBe('neutral');
  table.encounter.enemies[1].disposition = 'friendly';
  rerender(sheet());
  expect(select.getAttribute('data-disposition')).toBe('friendly');
  fireEvent.change(screen.getByLabelText('Attack or spell'), {target:{value:'blade'}});
  fireEvent.click(screen.getByRole('button',{name:/Roll Blade/}));
  await screen.findByText(/Scout took 7 slashing damage/);
  expect(api.post).toHaveBeenCalledWith('/api/sessions/table/encounter',{
    type:'damage',actorId:'b',targetKind:'npcs',targetId:'c',attack:'blade',token:'turn-1',
  });
});

it('shows saved d20 results and locks failed sets until combat ends', () => {
  const player = {...createEmptyPlayer(),id:'a',max_hp:10,current_hp:0,death_saves:[10,9,20,4,5,1]};
  render(<QueryClientProvider client={client}><DeathSaves game={game} info={player} close={vi.fn()} /></QueryClientProvider>);
  expect(screen.getByText('2/3 successes · 6/6 rolls')).toBeTruthy();
  expect(screen.getByText('You remain down until combat ends.')).toBeTruthy();
  expect(screen.queryByText(/Roll saving throw/)).toBeNull();
});

it('opens the active NPC directly and shows only the selected NPC form', async () => {
  const table = structuredClone(game);
  table.viewer = {role:'dm',characterId:null};
  table.encounter.turn = null;
  table.encounter.npcTurn = 'b';
  openTable(table);
  fireEvent.click(screen.getByRole('button',{name:'Open Wolf sheet'}));
  expect(screen.getByLabelText('Damage target')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Encounter'}));
  const source = screen.getByLabelText('NPC source');
  expect(screen.getByLabelText('Creature')).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
  fireEvent.change(source,{target:{value:'custom'}});
  expect(screen.queryByLabelText('Creature')).toBeNull();
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Wisp'}});
  fireEvent.click(screen.getByRole('button',{name:'Add NPC'}));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/sessions/table/encounter',{
    type:'spawn',name:'Wisp',hp:10,disposition:'enemy',token:'turn-1',
  }));
  fireEvent.change(source,{target:{value:'saved'}});
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(screen.getByRole('button',{name:'Import copy'})).toBeTruthy();
});
