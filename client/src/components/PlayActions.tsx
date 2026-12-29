import attacks from './attacks.json';
import { npcLabel, temperament } from '../session/sessionGrid';
import { AttackPicker, SpellBook } from './CombatOptions';
import { useAttack } from '../hooks/useAttack';
import { recommendedSpellSlots } from './spellSlots';
import { abilities } from './player_info';
import EffectEntries from './EffectEntries';
import { useRef, useState, type FormEvent } from 'react';
import type { EditableInfo, PlayAction, PlayEntityKind, SpellLevel } from './player_info';
import { spellLevels } from './player_info';
import { playActionError, usePlayActionMutation } from '../hooks/usePlayActions';
import { usePlayersQuery } from '../hooks/usePlayers';
import { useNpcsQuery } from '../hooks/useNpcs';
import { abilityContribution, boundedLog, positiveActionAmount, rerollTotal, rollDie, signed } from './playTools';
import PopupModal from './popup_modal';
import ModifierBreakdown from './ModifierBreakdown';
import EffectsEditorModal from './EffectsEditorModal';
import { FiEdit3 } from 'react-icons/fi';
import type { SessionSnapshot } from '../socket';
import { useEncounterCommand } from '../hooks/useEncounterCommand';

type LogEntry = { id: number; message: string };
type RollResult = { id: number; label: string; sides: number; die: number; modifier: number; total: number };

import type { PlaySection } from './playSections';

export default function PlayActions({ info, kind, game, section }: { section: PlaySection; info: EditableInfo; kind: PlayEntityKind; game?: SessionSnapshot }) {
  const actionMutation = usePlayActionMutation(kind, info.id);
  const players = usePlayersQuery(!game);
  const npcs = useNpcsQuery(!game);
  const encounterAction = useEncounterCommand(game);
  const [damage, setDamage] = useState('1');
  const [healing, setHealing] = useState('1');
  const [target, setTarget] = useState('');
  const capacity = recommendedSpellSlots(info);
  const selectedId = target.split(':')[1];
  const available = Object.fromEntries(spellLevels.map(level => [level, Math.min(capacity[level], info.spell_slots[level])]));
  const { picker, fields, damageDie, unavailable } = useAttack(game, info.id, selectedId, info.classes, available);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [clearedLog, setClearedLog] = useState<LogEntry[]>([]);
  const [rollResult, setRollResult] = useState<RollResult | null>(null);
  const [rollModalOpen, setRollModalOpen] = useState(false);
  const [effectsEditor, setEffectsEditor] = useState<'statuses' | 'passives' | null>(null);
  const nextLogId = useRef(1);
  const nextRollId = useRef(1);

  const addLog = (entry: string) => {
    setLog((current) => boundedLog(current, { id: nextLogId.current++, message: entry }));
  };

  const run = (action: PlayAction, success: string, onSuccess?: () => void) => {
    setError('');
    setMessage('');
    actionMutation.mutate(action, {
      onSuccess: () => {
        setMessage(success);
        addLog(success);
        onSuccess?.();
      },
      onError: (actionError) => setError(playActionError(actionError)),
    });
  };

  const submitAmount = (event: FormEvent, type: 'damage' | 'heal') => {
    event.preventDefault();
    const amount = positiveActionAmount(type === 'damage' ? damage : healing);
    if (!amount) {
      setError('Enter a whole number from 1 to 500.');
      return;
    }
    run({ type, amount }, type === 'damage' ? `Took ${amount} damage.` : `Healed for up to ${amount}.`);
  };

  const submitTargetDamage = (event: FormEvent) => {
    event.preventDefault();
    const separator = target.indexOf(':');
    const targetKind = target.slice(0, separator) as PlayEntityKind;
    const targetId = target.slice(separator + 1);
    if (unavailable || info.current_hp <= 0) {
      setError('Choose an available attack in range.');
      return;
    }
    if ((targetKind !== 'players' && targetKind !== 'npcs') || !targetId) {
      setError('Choose one of your saved characters or NPCs as the target.');
      return;
    }
    const candidates = targetKind === 'players' ? playerTargets : npcTargets;
    const selected = candidates.find(entry => String(entry.id) === targetId);
    if (!selected) { setError('Choose an available target.'); return; }
    const profile = attacks[picker.attack];
    const report = (amount?: number) => {
      const result = `${profile.name} · d${damageDie} rolled ${amount} · ${selected.name} took ${amount} ${profile.damage.toLowerCase()} damage.`;
      setMessage(result);
      addLog(result);
    };
    setError('');
    setMessage('');
    const onError = (err: unknown) => setError(playActionError(err));
    if (game) {
      encounterAction.mutate({ type: 'damage', actorId: info.id, ...fields, targetKind, targetId }, {
        onSuccess: report, onError,
      });
    } else {
      actionMutation.mutate({ type: 'deal_damage', ...fields, targetKind, targetId }, {
        onSuccess: result => report(result.roll), onError,
      });
    }
  };

  const spellAction = (level: SpellLevel, type: 'use_spell_slot' | 'restore_spell_slot') => {
    run({ type, level }, type === 'use_spell_slot' ? `Spent a level ${level} spell slot.` : `Restored a level ${level} spell slot.`);
  };

  const recordRoll = (label: string, sides: number, die: number, modifier = 0) => {
    const total = die + modifier;
    addLog(`${label}: ${die}${modifier ? ` ${signed(modifier)} = ${total}` : ''}.`);
    setRollResult({ id: nextRollId.current++, label, sides, die, modifier, total });
    setRollModalOpen(true);
    setMessage('');
    setError('');
  };

  const makeRoll = (label: string, sides: number, modifier = 0) => {
    recordRoll(label, sides, rollDie(sides), modifier);
  };

  const reroll = (addToTotal: boolean) => {
    if (!rollResult) return;
    const die = rollDie(rollResult.sides);
    const total = rerollTotal(rollResult.total, die, rollResult.modifier, addToTotal);
    addLog(`${rollResult.label}: rerolled d${rollResult.sides} for ${die}${addToTotal ? ` and added it for a total of ${total}` : rollResult.modifier ? ` ${signed(rollResult.modifier)} = ${total}` : ''}.`);
    setRollResult({ ...rollResult, id: nextRollId.current++, die, total });
  };

  const clearLog = () => {
    setClearedLog(log);
    setLog([]);
  };

  const restoreLog = () => {
    setLog((current) => [...current, ...clearedLog].slice(0, 50));
    setClearedLog([]);
  };

  const playerTargets = (game ? game.encounter.players : players.data || []).filter((entry) => ('hp' in entry ? entry.hp : entry.current_hp) > 0 && (kind !== 'players' || String(entry.id) !== String(info.id)));
  const npcTargets = (game ? game.encounter.enemies : npcs.data || []).filter((entry) => ('hp' in entry ? entry.hp : entry.current_hp) > 0 && (kind !== 'npcs' || String(entry.id) !== String(info.id)));
  const targetLoading = !game && (players.isLoading || npcs.isLoading);
  const targetUnavailable = !game && (players.isError || npcs.isError);
  const pending = actionMutation.isPending || encounterAction.isPending;
  const controlsDisabled = pending || rollModalOpen || effectsEditor !== null;
  const actionUsed = Boolean(game?.encounter.actionUsed);
  const slotLevels = game ? spellLevels.filter(level => capacity[level] > 0) : spellLevels;
  const selectedNpc = npcTargets.find(t => String(t.id) === selectedId);
  const selectedTarget = selectedNpc ?? playerTargets.find(t => String(t.id) === selectedId);
  const disposition = selectedNpc ? temperament(selectedNpc) : selectedTarget ? 'friendly' : undefined;

  return (
    <section className="play-action-dashboard" data-kind={kind} hidden={section === 'Gear' || section === 'Story'} aria-label="Campaign actions">
      <div className="play-action-feedback" aria-live="polite">
        {error && <p className="play-action-error" role="alert">{error}</p>}
        {!error && message && <p className="play-action-success">{message}</p>}
      </div>

      <section hidden={section !== 'Actions'} className="play-combat-group" aria-label="Combat and resources">
        <div className="play-action-grid">
          <section className="play-tool-card">
            <h4>Deal Damage</h4>
            <form onSubmit={submitTargetDamage}>
              <AttackPicker {...picker} />
              <select className="damage-target" data-disposition={disposition} id="damage-target" aria-label={game ? "Session target" : "Owned target"} disabled={pending || targetLoading} value={target} onChange={(event) => setTarget(event.target.value)}>
                <option value="">{targetLoading ? 'Loading targets…' : 'Choose target'}</option>
                {playerTargets.length > 0 && <optgroup label="Players">{playerTargets.map((entry) => <option key={`players:${entry.id}`} value={`players:${entry.id}`}>{entry.name || 'Unnamed player'}</option>)}</optgroup>}
                {npcTargets.length > 0 && <optgroup label={game ? "Encounter NPCs" : "NPCs"}>{npcTargets.map((entry) => <option key={`npcs:${entry.id}`} value={`npcs:${entry.id}`}>{game && npcLabel(temperament(entry), game.encounter.enemies.findIndex(n => n.id === entry.id))} {entry.name || 'Unnamed NPC'} ({temperament(entry)}){'hp' in entry && ` · ${entry.hp} HP`}</option>)}</optgroup>}
              </select>
              {!selectedNpc && selectedTarget && <p className="target-summary" data-disposition={disposition}>Friendly player</p>}
              <button className="button play-danger-button" disabled={controlsDisabled || actionUsed || unavailable || info.current_hp <= 0 || !selectedTarget} type="submit">
                Roll {attacks[picker.attack].name} · 1d{damageDie} and deal damage
              </button>
            </form>
            {targetUnavailable && <p className="play-tool-note">Some targets could not be loaded. Self actions are still available.</p>}
          </section>

          <section className="play-tool-card">
            <h4>Damage &amp; healing</h4>
            <form onSubmit={(event) => submitAmount(event, 'damage')}><div className="play-inline-control"><input id="self-damage" aria-label="Damage" placeholder="Damage" inputMode="numeric" value={damage} onChange={(event) => setDamage(event.target.value)} /><button className="button play-danger-button" disabled={controlsDisabled} type="submit">Take damage</button></div></form>
            <form onSubmit={(event) => submitAmount(event, 'heal')}><div className="play-inline-control"><input id="self-healing" aria-label="Healing" placeholder="Healing" inputMode="numeric" value={healing} onChange={(event) => setHealing(event.target.value)} /><button className="button" disabled={controlsDisabled || actionUsed} type="submit">Heal</button></div></form>
          </section>

        </div>

        {slotLevels.length > 0 && <>
        <SpellBook classes={picker.classes} available={Boolean(picker.slot)} choose={picker.choose} selected={picker.attack}
          target={selectedTarget?.name} />
        <section className="play-tool-card play-spell-actions">
          <h4>Spell Slot Controls</h4>
          <div>{slotLevels.map((level) => <article key={level}><strong>Level {level}</strong><span>{info.spell_slots[level]} / {capacity[level]} available</span><div><button disabled={controlsDisabled || actionUsed || !capacity[level] || info.spell_slots[level] === 0} type="button" onClick={() => spellAction(level, 'use_spell_slot')}>Use</button>{!game?.encounter.round && <button disabled={controlsDisabled || info.spell_slots[level] >= capacity[level]} type="button" onClick={() => spellAction(level, 'restore_spell_slot')}>Restore</button>}</div></article>)}</div>
        </section>
        </>}
      </section>

      <section hidden={section !== 'Effects'} className="play-effects-layout" aria-label="Character effects">
        <section className="play-tool-card play-effect-card" aria-label="Statuses">
          <div className="play-effect-heading">
            <h4>Statuses</h4><span>{info.statuses.length}</span>
            <button type="button" className="play-section-edit" aria-label="Edit statuses" disabled={controlsDisabled} onClick={() => setEffectsEditor('statuses')}><FiEdit3 aria-hidden="true" /></button>
          </div>
          {info.statuses.length
            ? <div className="play-status-list"><EffectEntries entries={info.statuses} /></div>
            : <p className="play-tool-note">No active statuses.</p>}
        </section>
        <section className="play-tool-card play-effect-card" aria-label="Passives">
          <div className="play-effect-heading">
            <h4>Passives</h4><span>{info.skills.length}</span>
            <button type="button" className="play-section-edit" aria-label="Edit passives" disabled={controlsDisabled} onClick={() => setEffectsEditor('passives')}><FiEdit3 aria-hidden="true" /></button>
          </div>
          {info.skills.length
            ? <div className="play-skill-actions"><EffectEntries entries={info.skills} /></div>
            : <p className="play-tool-note">No passives added.</p>}
        </section>
      </section>

      <section hidden={section !== 'Checks & log'} className="play-roll-layout" aria-label="Checks and roll history">
        <section className="play-tool-card"><h4>Ability Checks</h4><div className="play-check-grid">{abilities.map((ability) => { const contribution = abilityContribution(info, ability); return <button disabled={controlsDisabled} key={ability} type="button" onClick={() => makeRoll(`${ability.toUpperCase()} check`, 20, contribution.total)}><strong>{ability.toUpperCase()}</strong><ModifierBreakdown contribution={contribution} /></button>; })}</div></section>
        <section className="play-tool-card play-log-card">
          <div className="play-log-heading">
            <h4>Session Log</h4>
            <div className="play-log-actions">
              {clearedLog.length > 0 && <button disabled={controlsDisabled} type="button" onClick={restoreLog}>Restore</button>}
              {log.length > 0 && <button disabled={controlsDisabled} type="button" onClick={clearLog}>Clear</button>}
            </div>
          </div>
          {log.length ? <ol aria-label="Session action log">{log.map((entry) => <li key={entry.id}>{entry.message}</li>)}</ol> : <p className="play-tool-note">{clearedLog.length ? 'The log is cleared. Restore brings back the most recently cleared entries.' : 'Rolls and successful actions appear here for this session.'}</p>}
        </section>
      </section>
      <PopupModal
        isOpen={rollModalOpen && Boolean(rollResult)}
        isSuccess
        variant="roll"
        title={rollResult ? `d${rollResult.sides} rolled ${rollResult.die}` : 'Roll result'}
        message={rollResult && rollResult.label !== `d${rollResult.sides}` ? `${rollResult.label}${rollResult.modifier ? ` with a ${signed(rollResult.modifier)} modifier` : ''}.` : ''}
        actions={rollResult && <><button type="button" onClick={() => reroll(false)}>Reroll</button><button type="button" onClick={() => reroll(true)}>Reroll and add</button></>}
        footer={rollResult && <p className="popup-modal__total"><span>Total</span><strong>{rollResult.total}</strong></p>}
        onClose={() => setRollModalOpen(false)}
      />
      {effectsEditor && <EffectsEditorModal info={info} kind={kind} section={effectsEditor} onClose={() => setEffectsEditor(null)} />}
    </section>
  );
}
