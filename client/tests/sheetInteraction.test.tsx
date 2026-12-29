// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import Home from '../src/pages/Home'
import PlayInfo from '../src/components/PlayInfo'
import { Account } from '../src/drafts'
import AccountQueries from '../src/components/AccountQueries'
import { CreatePage } from '../src/pages/Create'
import Editor from '../src/components/SheetSectionEditorModal'
import { createEmptyPlayer, createEmptyNpc } from '../src/components/player_info'
import { saveResponse, normalizeItem } from '../src/validation/character'
import api from '../src/api'

vi.mock('../src/hooks/useProfile', () => ({useProfileQuery: () => ({ username:'Mage', loading:true })}))
vi.mock('../src/api', () => ({ default: { get: vi.fn(), patch: vi.fn(), post: vi.fn() } }))

const id = crypto.randomUUID()
const revision = crypto.randomUUID()
const sheet = { ...createEmptyPlayer(), id, sheet_revision:revision, name:'Rook',
  locations:[{id:'1',name:'Cave',relation:'Home',background:'Dark'}],
  inventory:[{...normalizeItem(),id:'2',clientId:undefined,name:'Bow',item_type:'Weapon'}] }

beforeEach(() => {
  const values = new Map<string,string>()
  vi.stubGlobal('localStorage', {
    getItem: (key:string) => values.get(key) ?? null,
    setItem: (key:string,value:string) => values.set(key,value),
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks() })

it('lets the owner recover an unversioned draft without overwriting a saved sheet', () => {
  const key = 'owner:playerDraft'
  localStorage.setItem(key, JSON.stringify({...sheet, sheet_revision:undefined}))
  render(<AccountQueries><Account.Provider value="owner"><CreatePage kind="players"/></Account.Provider></AccountQueries>)
  expect(screen.getByText('Save').hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByText('Keep as new draft'))
  expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
    id:'0', name:'Rook', request_id:expect.any(String), inventory:[{id:''}],
  })
  expect(api.post).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button',{name:'Locations'}))
  fireEvent.click(screen.getByRole('button',{name:'Edit'}))
  expect(screen.getByText('Save').hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByLabelText('Remove Cave'))
  expect(screen.getByText('Save').hasAttribute('disabled')).toBe(false)
  expect(screen.getByLabelText<HTMLInputElement>('Location name').value).toBe('')
})

it.each(['players','npcs'] as const)('keeps %s drafts separate and locks reset during a copy', async kind => {
  const pending = Promise.withResolvers<{data:object}>()
  vi.mocked(api.get).mockReturnValueOnce(pending.promise)
  render(<AccountQueries><Account.Provider value="owner"><CreatePage kind={kind}/></Account.Provider></AccountQueries>)
  const npc = kind === 'npcs'
  fireEvent.change(screen.getByLabelText(npc ? 'NPC ID' : 'Player ID'),{target:{value:id}})
  fireEvent.click(screen.getByText('Copy sheet'))
  for (const label of ['Reset','Save','Generate']) expect(screen.getByText(label).hasAttribute('disabled')).toBe(true)
  pending.resolve({data:npc ? {npc:{...createEmptyNpc(),...sheet}} : {player:sheet}})
  await screen.findByRole('dialog')
  const key = 'owner:' + (npc ? 'npcDraft' : 'playerDraft')
  await waitFor(() => expect(JSON.parse(localStorage.getItem(key)!).name).toBe('Rook'))
  const draft = JSON.parse(localStorage.getItem(key)!)
  expect(draft).toMatchObject({id:'0',name:'Rook',locations:[{id:''}],inventory:[{id:''}]})
  expect(draft.sheet_revision).toBeUndefined()
  expect(localStorage.getItem('owner:' + (npc ? 'playerDraft' : 'npcDraft'))).toBeNull()
  fireEvent.click(screen.getByLabelText('Close popup'))
  fireEvent.click(screen.getByText('Reset'))
  const reset = JSON.parse(localStorage.getItem(key)!)
  expect(reset.request_id).not.toBe(draft.request_id)
  expect(reset.name).toBe('')
})

it.each(['locations','inventory'] as const)('keeps %s selections across refetch and rejects a changed revision', async section => {
  const onClose = vi.fn()
  const form = (version:string) => <AccountQueries><Editor section={section} kind="players" onClose={onClose}
    info={saveResponse({player:{...sheet,sheet_revision:version}},'players')}/></AccountQueries>
  const {rerender} = render(form(revision))
  const label = section === 'locations' ? 'Location' : 'Item'
  const picker = screen.getByLabelText(label+' to edit') as HTMLSelectElement
  fireEvent.change(picker,{target:{value:picker.options[1].value}})
  fireEvent.change(screen.getByLabelText(label+' name'),{target:{value:'Updated'}})
  rerender(form(revision))
  expect(picker.selectedIndex).toBe(1)
  const save = screen.getByText('Save '+label.toLowerCase())
  vi.mocked(api.patch).mockResolvedValueOnce({data:{player:sheet}})
  fireEvent.click(save)
  await waitFor(()=>expect(onClose).toHaveBeenCalledOnce())
  expect(api.patch).toHaveBeenCalledWith('/api/players/'+id,expect.objectContaining({
    sheet_revision:revision,[section]:[expect.objectContaining({name:'Updated'})],
  }))
  rerender(form(crypto.randomUUID()))
  fireEvent.click(save)
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(api.patch).toHaveBeenCalledOnce()
})

it('isolates a late save completion from the next account', () => {
  const caches: QueryClient[] = []
  function Probe() {
    caches.push(useQueryClient())
    return null
  }
  const {rerender} = render(<AccountQueries key="a"><Probe/></AccountQueries>)
  rerender(<AccountQueries key="b"><Probe/></AccountQueries>)
  caches[0].setQueryData(['players'],[sheet])
  expect(caches.at(-1)?.getQueryData(['players'])).toBeUndefined()
})

it('rejects partial or corrupt save results before replacing a draft', () => {
  for (const player of [{}, {...sheet,inventory:undefined},{...sheet,id:'0'},{...sheet,death_saves:[21]}]) {
    expect(()=>saveResponse({player},'players')).toThrow('invalid players save')
  }
})

it('renders the signed-in home page, progress and links to the correct rosters and forms', () => {
  render(<MemoryRouter><Home/></MemoryRouter>)
  expect(screen.getByRole('status').textContent).toContain('Loading profile')
  expect(screen.getByText('Welcome, Mage!')).toBeTruthy()
  expect(screen.getAllByRole('link').map(link=>link.getAttribute('href')).sort())
    .toEqual(['/char_list','/create','/create-npc','/npc_list','/session'])
})

it('keeps local rolls out of server actions and restores cleared history', async () => {
  vi.mocked(api.get).mockResolvedValue({data:{players:[],npcs:[]}})
  render(<AccountQueries><PlayInfo info={saveResponse({player:sheet},'players')} label="Player"/></AccountQueries>)
  for (const label of ['Take damage','Heal','Deal Damage']) expect(screen.getByText(label)).toBeTruthy()
  fireEvent.click(screen.getByText('Checks & log'))
  const roll = screen.getByRole('button',{name:/^STR/})
  roll.focus()
  fireEvent.click(roll)
  expect(screen.getByRole('dialog').textContent).toContain('d20 rolled')
  fireEvent.click(screen.getByText('Reroll and add'))
  fireEvent.keyDown(screen.getByRole('dialog'),{key:'Escape'})
  expect(document.activeElement).toBe(roll)
  fireEvent.click(screen.getByText('Clear'))
  expect(screen.queryByLabelText('Session action log')).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'Restore'}))
  expect(screen.getByLabelText('Session action log').textContent).toContain('STR')
  expect(api.post).not.toHaveBeenCalled()
})

it('confirms inventory removal and sends only inventory and equipment with the revision',async () => {
  vi.mocked(api.get).mockResolvedValue({data:{players:[],npcs:[]}})
  vi.mocked(api.patch).mockResolvedValue({data:{player:{...sheet,inventory:[]}}})
  render(<AccountQueries><PlayInfo info={saveResponse({player:sheet},'players')} label="Player"/></AccountQueries>)
  fireEvent.click(screen.getByText('Gear'))
  fireEvent.click(screen.getByLabelText('Delete Bow'))
  expect(api.patch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Delete item'))
  await waitFor(()=>expect(api.patch).toHaveBeenCalledWith('/api/players/'+id,{
    section:'inventory',sheet_revision:revision,inventory:[],equipped_items:sheet.equipped_items,
  }))
  expect(await screen.findByText('Saved')).toBeTruthy()
})

it.each(['statuses','passives'])('opens the focused %s editor and cancels without writes',section=>{
  vi.mocked(api.get).mockResolvedValue({data:{players:[],npcs:[]}})
  render(<AccountQueries><PlayInfo info={saveResponse({player:sheet},'players')} label="Player"/></AccountQueries>)
  fireEvent.click(screen.getByText('Effects'))
  fireEvent.click(screen.getByLabelText('Edit '+section))
  expect(screen.getByRole('dialog').textContent?.toLowerCase()).toContain(section)
  fireEvent.click(screen.getByText('Cancel'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(api.patch).not.toHaveBeenCalled()
})

it('preserves edits across sections, validates a copied location and submits the edited draft once',async () => {
  const pending = Promise.withResolvers<{data:object}>()
  vi.mocked(api.post).mockReturnValueOnce(pending.promise)
  vi.mocked(api.get).mockResolvedValueOnce({data:{location:sheet.locations[0]}})
  render(<AccountQueries><Account.Provider value="owner"><CreatePage kind="players"/></Account.Provider></AccountQueries>)
  fireEvent.change(screen.getByLabelText('Character name'), {target:{value:'Rook'}})
  fireEvent.click(screen.getByText('Roll all abilities'))
  fireEvent.click(screen.getByRole('button',{name:'Locations'}))
  const reference = screen.getByLabelText('Copy location by ID')
  fireEvent.change(reference,{target:{value:'players:1'}})
  fireEvent.keyDown(reference,{key:'Enter'})
  expect(await screen.findByDisplayValue('Cave')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Close popup'))
  fireEvent.keyDown(screen.getByLabelText('Location name'),{key:'Enter'})
  fireEvent.click(screen.getByText('Basics'))
  expect(screen.getByDisplayValue('Rook')).toBeTruthy()
  fireEvent.click(screen.getByText('Save'))
  await waitFor(()=>expect(api.post).toHaveBeenCalledOnce())
  expect(api.post).toHaveBeenCalledWith('/api/players',expect.objectContaining({
    request_id:expect.any(String),name:'Rook',locations:[{name:'Cave',relation:'Home',background:'Dark'}],
  }))
  expect(screen.getByText('Reset').hasAttribute('disabled')).toBe(true)
  pending.resolve({data:{player:sheet}})
  expect(await screen.findByText('Character saved successfully!')).toBeTruthy()
})
