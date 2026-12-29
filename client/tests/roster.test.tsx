// @vitest-environment jsdom
import { Account } from '../src/drafts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Characters from '../src/pages/Char_list';
import Npcs from '../src/pages/Npc_list';
import { createEmptyPlayer, createEmptyNpc } from '../src/components/player_info';
import api from '../src/api';

vi.mock('../src/api', () => ({ default: { get: vi.fn(), delete: vi.fn() } }));

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe.each(['player', 'npc'] as const)('%s roster', kind => {
  const npc = kind === 'npc';
  const plural = kind + 's';
  const draftKey = 'owner:' + kind + 'Draft';
  const otherKey = npc ? 'owner:playerDraft' : 'owner:npcDraft';
  const info = { ...(npc ? createEmptyNpc() : createEmptyPlayer()), id: '00000000-0000-4000-8000-000000000001', name: 'Rook', sheet_revision: crypto.randomUUID() };
  const path = '/api/' + plural;

  async function openRoster() {
    localStorage.setItem(otherKey, 'untouched');
    vi.mocked(api.get).mockResolvedValueOnce({ data: { [plural]: [info] } });
    render(
      <QueryClientProvider client={client}>
        <Account.Provider value="owner"><MemoryRouter>
          <Routes>
            <Route path="/" element={npc ? <Npcs /> : <Characters />} />
            <Route path={npc ? '/create-npc' : '/create'} element={<h1>Editor</h1>} />
          </Routes>
        </MemoryRouter></Account.Provider>
      </QueryClientProvider>,
    );
    await screen.findByRole('heading', { name: 'Rook' });
    expect(api.get).toHaveBeenCalledWith(path);
    expect(screen.getByRole('heading', { name: npc ? 'NPC List' : 'Player List' })).toBeTruthy();
    expect(Boolean(screen.queryByText('Type:'))).toBe(npc);
    if (npc) expect(screen.getByText(createEmptyNpc().type)).toBeTruthy();
  }

  it('waits for full details before opening the editor, preserving the other draft', async () => {
    await openRoster();
    const pending = Promise.withResolvers<{ data: object }>();
    vi.mocked(api.get).mockImplementationOnce(() => pending.promise);
    const edit = screen.getByRole('button', { name: 'Edit' });
    fireEvent.click(edit);
    await waitFor(() => expect(edit.hasAttribute('disabled')).toBe(true));
    expect(api.get).toHaveBeenLastCalledWith(path + '/00000000-0000-4000-8000-000000000001');
    expect(localStorage.getItem(draftKey)).toBeNull();
    expect(screen.queryByText('Editor')).toBeNull();
    pending.resolve({ data: { [kind]: { ...info, background: 'From detail request' } } });
    await screen.findByText('Editor');
    expect(JSON.parse(localStorage.getItem(draftKey)!)).toMatchObject({ id: '00000000-0000-4000-8000-000000000001', background: 'From detail request' });
    expect(localStorage.getItem(otherKey)).toBe('untouched');
  });

  it('leaves the existing draft and roster intact after a failed edit', async () => {
    await openRoster();
    localStorage.setItem(draftKey, 'unsaved');
    vi.mocked(api.get).mockRejectedValueOnce(new Error('Unavailable'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(client.getMutationCache().getAll()[0]?.state.status).toBe('error'));
    expect(screen.queryByText('Editor')).toBeNull();
    expect(screen.getByText('Rook')).toBeTruthy();
    expect(localStorage.getItem(draftKey)).toBe('unsaved');
  });

  it('removes only the matching detail, list entry and draft after a successful delete', async () => {
    await openRoster();
    localStorage.setItem(draftKey, JSON.stringify(info));
    client.setQueryData([plural, '00000000-0000-4000-8000-000000000001'], info);
    client.setQueryData([plural, '43'], { id: '43' });
    vi.mocked(api.delete).mockResolvedValueOnce({});
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByText('Rook')).toBeNull());
    expect(api.delete).toHaveBeenCalledWith(path + '/00000000-0000-4000-8000-000000000001');
    expect(client.getQueryData([plural])).toEqual([]);
    expect(client.getQueryData([plural, '00000000-0000-4000-8000-000000000001'])).toBeUndefined();
    expect(client.getQueryData([plural, '43'])).toEqual({ id: '43' });
    expect(JSON.parse(localStorage.getItem(draftKey)!)).toEqual(npc ? createEmptyNpc() : createEmptyPlayer());
    expect(localStorage.getItem(otherKey)).toBe('untouched');
  });
});
