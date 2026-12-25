// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createEmptyPlayer, createEmptyNpc } from '../src/components/player_info';
import { preparePlayerForSave } from '../src/components/characterRolls';
import PlayInfo from '../src/components/PlayInfo';
import { CreatePage } from '../src/pages/Create';
import type { SessionSnapshot } from '../src/socket';

vi.mock('../src/api', () => ({ default: { get: vi.fn(async () => ({ data: { players: [], npcs: [] } })) } }));
vi.mock('../src/socket', () => ({ socket: {} }));
const player = { ...createEmptyPlayer(), name: 'Rook', id: 'a', current_hp: 5, max_hp: 12 };
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
afterEach(() => { cleanup(); client.clear(); });

it('retains the name across creation sections and reserves health fields for NPCs', () => {
  const view = (kind: 'players' | 'npcs') =>
    <QueryClientProvider client={client}><CreatePage key={kind} kind={kind} /></QueryClientProvider>;
  const { rerender } = render(view('players'));
  expect(screen.queryByLabelText(/hit points/i)).toBeNull();
  fireEvent.change(screen.getByLabelText('Character name'), { target: { value: 'Rook' } });
  fireEvent.click(screen.getByRole('button', { name: 'Inventory' }));
  expect(screen.queryByRole('textbox', { name: 'Character name' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Basics' }));
  expect(screen.getByDisplayValue('Rook')).toBeTruthy();
  rerender(view('npcs'));
  expect(screen.getByLabelText('Maximum hit points')).toBeTruthy();
});

it('initializes a manually created player and preserves saved damage and downed states', () => {
  const fresh = preparePlayerForSave({ ...createEmptyPlayer(), classes: ['Fighter'], level: 1, con: 10 });
  expect(fresh).toMatchObject({ current_hp: 10, max_hp: 10 });
  expect(preparePlayerForSave(player)).toBe(player);
  expect(preparePlayerForSave({ ...player, current_hp: 0 }).current_hp).toBe(0);
});

it('keeps player totals off the sheet and lets waiting players browse without acting', () => {
  const game: SessionSnapshot = {
    sessionId: 'table', viewer: { role: 'player', characterId: 'a' }, characterIds: ['a'],
    encounter: { moveUsed: false, actionUsed: false, dmIcon: 'default', token: 'turn', round: 1, turn: 'b', players: [], enemies: [] },
  };
  const view = (session?: SessionSnapshot) =>
    <QueryClientProvider client={client}><PlayInfo info={player} label="Player" game={session} /></QueryClientProvider>;
  const { rerender } = render(view());
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.queryByText('Hit Points')).toBeNull();
  fireEvent.change(screen.getByLabelText('Damage'), { target: { value: '7' } });
  rerender(view(game));
  expect(screen.queryByText(/5\/12 HP/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Gear' }));
  expect(screen.getByRole('heading', { name: 'Inventory' })).toBeTruthy();
  expect(screen.getByLabelText('Add or edit inventory items').matches(':disabled')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
  expect(screen.getByDisplayValue('7')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Heal' }).matches(':disabled')).toBe(true);
  rerender(<QueryClientProvider client={client}><PlayInfo info={createEmptyNpc()} label="NPC" /></QueryClientProvider>);
  expect(screen.getByRole('progressbar')).toBeTruthy();
});
