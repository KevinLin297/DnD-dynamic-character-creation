import type { Terrain } from '../socket'

export default function TerrainIcon({ kind }: { kind: Terrain['biome'] | 'loot' }) {
  return <svg className="terrain-icon" viewBox="0 0 40 40" aria-hidden="true" fill="currentColor">
    {kind === 'Woodland' && <>
      <path d="M17 31h6v6h-6z" fill="#ae8661"/>
      <path d="M20 2 9 17h5L6 25h6L3 33h34l-9-8h6l-8-8h5z"/>
      <path d="M20 3v29H6l10-8h-6l9-8h-6z" fill="#fff" opacity=".22"/>
    </>}
    {kind === 'Highlands' && <>
      <path d="M1 33 16 5l7 13 5-8 11 23z"/>
      <path d="m10 16 6-11 7 13-7-4-3 4zm13 2 5-8 5 10-5-3-3 4z" fill="#e4edf3"/>
      <path d="M16 18 6 31h18z" opacity=".3" fill="black"/>
    </>}
    {kind === 'Ruins' && <path d="M4 6h9v8H4zm12 0h9v8h-9zm12 0h8v8h-8zM4 17h15v7H4zm18 0h14v7H22zM4 27h9v7H4zm12 0h9v7h-9zm12 0h8v7h-8z"/>}
    {kind === 'loot' && <>
      <path d="M4 18v-3q0-8 8-8h16q8 0 8 8v3zm0 3h32v12H4z" fill="#8c5625" stroke="#ffd478" strokeWidth="2.5"/>
      <path d="M10 8h3v24h-3zm17 0h3v24h-3zM3 17h34v4H3zm13-1h8v10h-8z" fill="#ffd478"/>
      <circle cx="20" cy="21" r="2" fill="#432b13"/>
    </>}
  </svg>
}
