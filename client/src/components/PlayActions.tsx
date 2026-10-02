import { useRef, useState, type FormEvent } from 'react';
import type { AbilityName, EditableInfo, PlayAction, PlayEntityKind, SpellLevel } from './player_info';
import { spellLevels } from './player_info';
import { playActionError, usePlayActionMutation } from '../hooks/usePlayActions';
import { usePlayersQuery } from '../hooks/usePlayers';
import { useNpcsQuery } from '../hooks/useNpcs';
import { abilityModifier, boundedLog, DIE_SIZES, positiveActionAmount, rollDie, signed } from './playTools';
import PopupModal from './popup_modal';

const abilities: AbilityName[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
type LogEntry = { id: number; message: string };
type RollResult = { id: number; label: string; sides: number; die: number; modifier: number; total: number };

export default function PlayActions({ info, kind }: { info: EditableInfo; kind: PlayEntityKind }) {
  const actionMutation = usePlayActionMutation(kind, info.id);
  const players = usePlayersQuery();
  const npcs = useNpcsQuery();
  const [damage, setDamage] = useState('1');
  const [healing, setHealing] = useState('1');
  const [target, setTarget] = useState('');
  const [targetDamage, setTargetDamage] = useState('1');
  const [damageDie, setDamageDie] = useState(6);
  const [status, setStatus] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [clearedLog, setClearedLog] = useState<LogEntry[]>([]);
  const [rollResult, setRollResult] = useState<RollResult | null>(null);
  const [rollModalOpen, setRollModalOpen] = useState(false);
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
    run({ type, amount }, type === 'damage' ? `Took ${amount} damage.` : `Recovered up to ${amount} hit points.`);
  };

  const submitTargetDamage = (event: FormEvent) => {
    event.preventDefault();
    const amount = positiveActionAmount(targetDamage);
    const separator = target.indexOf(':');
    const targetKind = target.slice(0, separator) as PlayEntityKind;
    const targetId = target.slice(separator + 1);
    if (!amount) {
      setError('Enter target damage as a whole number from 1 to 500.');
      return;
    }
    if ((targetKind !== 'players' && targetKind !== 'npcs') || !targetId) {
      setError('Choose one of your saved characters or NPCs as the target.');
      return;
    }
    const candidates = targetKind === 'players' ? players.data : npcs.data;
    const targetName = (candidates || []).find((entry) => String(entry.id) === targetId)?.name || 'Target';
    run({ type: 'deal_damage', targetKind, targetId, amount }, `${targetName} took ${amount} damage.`);
  };

  const submitStatus = (event: FormEvent) => {
    event.preventDefault();
    const nextStatus = status.trim();
    if (!nextStatus || nextStatus.length > 160) {
      setError('Enter a status from 1 to 160 characters.');
      return;
    }
    run({ type: 'add_status', status: nextStatus }, `Applied ${nextStatus}.`, () => setStatus(''));
  };

  const toggleSkill = (name: string) => {
    const activeStatus = `Active: ${name}`;
    const active = info.statuses.some((entry) => entry.toLocaleLowerCase() === activeStatus.toLocaleLowerCase());
    run(
      { type: active ? 'remove_status' : 'add_status', status: activeStatus },
      `${name} ${active ? 'deactivated' : 'activated'}.`,
    );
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

  const rollDamage = () => {
    const rolled = rollDie(damageDie);
    setTargetDamage(String(rolled));
    recordRoll('Damage roll', damageDie, rolled);
  };

  const clearLog = () => {
    setClearedLog(log);
    setLog([]);
  };

  const restoreLog = () => {
    setLog((current) => [...current, ...clearedLog].slice(0, 50));
    setClearedLog([]);
  };

  const playerTargets = (players.data || []).filter((entry) => kind !== 'players' || String(entry.id) !== String(info.id));
  const npcTargets = (npcs.data || []).filter((entry) => kind !== 'npcs' || String(entry.id) !== String(info.id));
  const targetLoading = players.isLoading || npcs.isLoading;
  const targetUnavailable = players.isError || npcs.isError;
  const pending = actionMutation.isPending;

  return (
    <section className="play-action-dashboard" aria-labelledby="play-actions-heading">
      <div className="play-action-heading">
        <div><p className="play-eyebrow">Live session</p><h3 id="play-actions-heading">Campaign Actions</h3></div>
        <span className="play-action-state">{pending ? 'Updating…' : 'Ready'}</span>
      </div>
      <div className="play-action-feedback" aria-live="polite">
        {error && <p className="play-action-error" role="alert">{error}</p>}
        {!error && message && <p className="play-action-success">{message}</p>}
      </div>

      <div className="play-action-grid">
        <section className="play-tool-card">
          <h4>Hit Points</h4>
          <form onSubmit={(event) => submitAmount(event, 'damage')}><label htmlFor="self-damage">Damage</label><div className="play-inline-control"><input id="self-damage" inputMode="numeric" value={damage} onChange={(event) => setDamage(event.target.value)} /><button className="button play-danger-button" disabled={pending} type="submit">Take damage</button></div></form>
          <form onSubmit={(event) => submitAmount(event, 'heal')}><label htmlFor="self-healing">Healing</label><div className="play-inline-control"><input id="self-healing" inputMode="numeric" value={healing} onChange={(event) => setHealing(event.target.value)} /><button className="button" disabled={pending} type="submit">Heal</button></div></form>
        </section>

        <section className="play-tool-card">
          <h4>Deal Damage</h4>
          <form onSubmit={submitTargetDamage}>
            <label htmlFor="damage-target">Owned target</label>
            <select id="damage-target" disabled={pending || targetLoading} value={target} onChange={(event) => setTarget(event.target.value)}>
              <option value="">{targetLoading ? 'Loading targets…' : 'Choose target'}</option>
              {playerTargets.length > 0 && <optgroup label="Players">{playerTargets.map((entry) => <option key={`players:${entry.id}`} value={`players:${entry.id}`}>{entry.name || 'Unnamed player'}</option>)}</optgroup>}
              {npcTargets.length > 0 && <optgroup label="NPCs">{npcTargets.map((entry) => <option key={`npcs:${entry.id}`} value={`npcs:${entry.id}`}>{entry.name || 'Unnamed NPC'}</option>)}</optgroup>}
            </select>
            <label htmlFor="target-damage">Damage</label>
            <div className="play-inline-control"><input id="target-damage" inputMode="numeric" value={targetDamage} onChange={(event) => setTargetDamage(event.target.value)} /><button className="button play-danger-button" disabled={pending || !target} type="submit">Deal damage</button></div>
            <div className="play-damage-roll"><select aria-label="Damage die" value={damageDie} onChange={(event) => setDamageDie(Number(event.target.value))}>{DIE_SIZES.filter((sides) => sides <= 20).map((sides) => <option key={sides} value={sides}>d{sides}</option>)}</select><button disabled={pending} type="button" onClick={rollDamage}>Roll damage</button></div>
          </form>
          {targetUnavailable && <p className="play-tool-note">Some targets could not be loaded. Self actions are still available.</p>}
        </section>

        <section className="play-tool-card play-status-card">
          <h4>Statuses</h4>
          <form onSubmit={submitStatus}><label htmlFor="new-status">Apply a condition or effect</label><div className="play-inline-control"><input id="new-status" maxLength={160} value={status} onChange={(event) => setStatus(event.target.value)} /><button className="button" disabled={pending} type="submit">Apply</button></div></form>
          {info.statuses.length ? <div className="play-status-list">{info.statuses.map((entry) => <button disabled={pending} key={entry} type="button" onClick={() => run({ type: 'remove_status', status: entry }, `Removed ${entry}.`)} aria-label={`Remove ${entry}`}>{entry}<span aria-hidden="true">×</span></button>)}</div> : <p className="play-tool-note">No active statuses.</p>}
        </section>

        <section className="play-tool-card">
          <h4>Skills &amp; Passives</h4>
          {info.skills.length ? <div className="play-skill-actions">{info.skills.map((skill) => {
            const active = info.statuses.some((entry) => entry.toLocaleLowerCase() === `active: ${skill.name}`.toLocaleLowerCase());
            return <button className={active ? 'is-active' : ''} disabled={pending} key={skill.clientId} type="button" onClick={() => toggleSkill(skill.name)} aria-pressed={active}><strong>{skill.name}</strong><span>{active ? 'Active — deactivate' : 'Activate'}</span></button>;
          })}</div> : <p className="play-tool-note">Add skills or passives in the character editor.</p>}
        </section>
      </div>

      <section className="play-tool-card play-spell-actions">
        <h4>Spell Slot Controls</h4>
        <div>{spellLevels.map((level) => <article key={level}><strong>Level {level}</strong><span>{info.spell_slots[level]} available</span><div><button disabled={pending || info.spell_slots[level] === 0} type="button" onClick={() => spellAction(level, 'use_spell_slot')}>Use</button><button disabled={pending || info.spell_slots[level] >= 99} type="button" onClick={() => spellAction(level, 'restore_spell_slot')}>Restore</button></div></article>)}</div>
      </section>

      <div className="play-roll-layout">
        <section className="play-tool-card"><h4>Ability Checks</h4><div className="play-check-grid">{abilities.map((ability) => { const modifier = abilityModifier(info[ability]); return <button key={ability} type="button" onClick={() => makeRoll(`${ability.toUpperCase()} check`, 20, modifier)}><strong>{ability.toUpperCase()}</strong><span>{signed(modifier)}</span></button>; })}</div><button className="button play-initiative" type="button" onClick={() => makeRoll('Initiative', 20, abilityModifier(info.dex))}>Roll initiative ({signed(abilityModifier(info.dex))})</button></section>
        <section className="play-tool-card play-dice-tray">
          <div className="play-dice-heading"><div><p className="play-eyebrow">Current roll</p><h4>Dice Tray</h4></div>{rollResult && <span>{rollResult.label}</span>}</div>
          <div className="play-die-stage" aria-live="polite">
            {rollResult ? (
              <div className="play-roll-display" key={rollResult.id}>
                <div className={`play-die-visual play-die-d${rollResult.sides}`} aria-label={`d${rollResult.sides} rolled ${rollResult.die}`}>
                  <span>d{rollResult.sides}</span>
                  <strong>{rollResult.die}</strong>
                </div>
                <div className="play-roll-total">
                  <span>{rollResult.modifier ? `${rollResult.die} ${signed(rollResult.modifier)}` : `d${rollResult.sides}`}</span>
                  <strong>{rollResult.total}</strong>
                  <small>Total</small>
                </div>
              </div>
            ) : <p>Choose a die or make a check to begin.</p>}
          </div>
          <div className="play-dice-grid">{DIE_SIZES.map((sides) => <button className={rollResult?.sides === sides ? 'is-rolling' : ''} aria-pressed={rollResult?.sides === sides} key={sides} type="button" onClick={() => makeRoll(`d${sides}`, sides)}>d{sides}</button>)}</div>
        </section>
        <section className="play-tool-card play-log-card">
          <div className="play-log-heading">
            <h4>Session Log</h4>
            <div className="play-log-actions">
              {clearedLog.length > 0 && <button type="button" onClick={restoreLog}>Restore</button>}
              {log.length > 0 && <button type="button" onClick={clearLog}>Clear</button>}
            </div>
          </div>
          {log.length ? <ol aria-label="Session action log">{log.map((entry) => <li key={entry.id}>{entry.message}</li>)}</ol> : <p className="play-tool-note">{clearedLog.length ? 'The log is cleared. Restore brings back the most recently cleared entries.' : 'Rolls and successful actions appear here for this session.'}</p>}
        </section>
      </div>
      <PopupModal
        isOpen={rollModalOpen && Boolean(rollResult)}
        isSuccess
        variant="roll"
        title={rollResult ? `${rollResult.label} result` : 'Roll result'}
        message={rollResult ? `d${rollResult.sides} rolled ${rollResult.die}${rollResult.modifier ? ` ${signed(rollResult.modifier)} modifier` : ''}. Total: ${rollResult.total}.` : ''}
        onClose={() => setRollModalOpen(false)}
      />
    </section>
  );
}
