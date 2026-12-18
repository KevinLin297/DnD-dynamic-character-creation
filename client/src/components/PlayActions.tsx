import { useRef, useState, type FormEvent } from 'react';
import type { AbilityName, EditableInfo, PlayAction, PlayEntityKind, SpellLevel } from './player_info';
import { spellLevels } from './player_info';
import { playActionError, usePlayActionMutation } from '../hooks/usePlayActions';
import { usePlayersQuery } from '../hooks/usePlayers';
import { useNpcsQuery } from '../hooks/useNpcs';
import { abilityContribution, boundedLog, DIE_SIZES, positiveActionAmount, rerollTotal, rollDie, signed } from './playTools';
import PopupModal from './popup_modal';
import ModifierBreakdown from './ModifierBreakdown';
import EffectsEditorModal from './EffectsEditorModal';
import { FiEdit3 } from 'react-icons/fi';
import type { SessionSnapshot } from '../socket';
import { useEncounterCommand } from '../hooks/useEncounterCommand';

const abilities: AbilityName[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
type LogEntry = { id: number; message: string };
type RollResult = { id: number; label: string; sides: number; die: number; modifier: number; total: number };

export default function PlayActions({ info, kind, game }: { info: EditableInfo; kind: PlayEntityKind; game?: SessionSnapshot }) {
  const actionMutation = usePlayActionMutation(kind, info.id);
  const players = usePlayersQuery(!game);
  const npcs = useNpcsQuery(!game);
  const encounterAction = useEncounterCommand(game);
  const [damage, setDamage] = useState('1');
  const [healing, setHealing] = useState('1');
  const [target, setTarget] = useState('');
  const [targetDamage, setTargetDamage] = useState('1');
  const [damageDie, setDamageDie] = useState(6);
  const [diceAbility, setDiceAbility] = useState<AbilityName | 'none'>('none');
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
    const candidates = targetKind === 'players' ? playerTargets : npcTargets;
    const selected = candidates.find(entry => String(entry.id) === targetId);
    if (!selected) { setError('Choose an available target.'); return; }
    const targetName = selected.name || 'Target';
    if (game) {
      setError('');
      encounterAction.mutate({ type: 'damage', targetKind, targetId, amount }, {
        onSuccess: () => addLog(`Dealt ${amount} damage to ${targetName}.`),
        onError: err => setError(playActionError(err)),
      });
      return;
    }
    run({ type: 'deal_damage', targetKind, targetId, amount }, `${targetName} took ${amount} damage.`);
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

  const playerTargets = (game ? game.encounter.players : players.data || []).filter((entry) => kind !== 'players' || String(entry.id) !== String(info.id));
  const npcTargets = (game ? game.encounter.enemies : npcs.data || []).filter((entry) => kind !== 'npcs' || String(entry.id) !== String(info.id));
  const targetLoading = !game && (players.isLoading || npcs.isLoading);
  const targetUnavailable = !game && (players.isError || npcs.isError);
  const pending = actionMutation.isPending || encounterAction.isPending;
  const controlsDisabled = pending || rollModalOpen || effectsEditor !== null;
  const diceModifier = diceAbility === 'none' ? 0 : abilityContribution(info, diceAbility).total;

  return (
    <section className="play-action-dashboard" data-kind={kind} aria-labelledby="play-actions-heading">
      <div className="play-action-heading">
        <div><p className="play-eyebrow">Live session</p><h3 id="play-actions-heading">Campaign Actions</h3></div>
      </div>
      <div className="play-action-feedback" aria-live="polite">
        {error && <p className="play-action-error" role="alert">{error}</p>}
        {!error && message && <p className="play-action-success">{message}</p>}
      </div>

      <section className="play-combat-group" aria-label="Combat and resources">
        <div className="play-action-grid">
          <section className="play-tool-card">
            <h4>Hit Points</h4>
            <form onSubmit={(event) => submitAmount(event, 'damage')}><div className="play-inline-control"><input id="self-damage" aria-label="Damage" placeholder="Damage" inputMode="numeric" value={damage} onChange={(event) => setDamage(event.target.value)} /><button className="button play-danger-button" disabled={controlsDisabled} type="submit">Take damage</button></div></form>
            <form onSubmit={(event) => submitAmount(event, 'heal')}><div className="play-inline-control"><input id="self-healing" aria-label="Healing" placeholder="Healing" inputMode="numeric" value={healing} onChange={(event) => setHealing(event.target.value)} /><button className="button" disabled={controlsDisabled} type="submit">Heal</button></div></form>
          </section>

          <section className="play-tool-card">
            <h4>Deal Damage</h4>
            <form onSubmit={submitTargetDamage}>
              <select id="damage-target" aria-label={game ? "Session target" : "Owned target"} disabled={pending || targetLoading} value={target} onChange={(event) => setTarget(event.target.value)}>
                <option value="">{targetLoading ? 'Loading targets…' : 'Choose target'}</option>
                {playerTargets.length > 0 && <optgroup label="Players">{playerTargets.map((entry) => <option key={`players:${entry.id}`} value={`players:${entry.id}`}>{entry.name || 'Unnamed player'}</option>)}</optgroup>}
                {npcTargets.length > 0 && <optgroup label={game ? "Encounter enemies" : "NPCs"}>{npcTargets.map((entry, index) => <option key={`npcs:${entry.id}`} value={`npcs:${entry.id}`}>{entry.name || 'Unnamed NPC'}{'hp' in entry && ` #${index + 1} · ${entry.hp} HP`}</option>)}</optgroup>}
              </select>
              <div className="play-inline-control"><input id="target-damage" aria-label="Damage" placeholder="Damage" inputMode="numeric" value={targetDamage} onChange={(event) => setTargetDamage(event.target.value)} /><button className="button play-danger-button" disabled={controlsDisabled || !target} type="submit">Deal damage</button></div>
              <div className="play-damage-roll"><select aria-label="Damage die" value={damageDie} onChange={(event) => setDamageDie(Number(event.target.value))}>{DIE_SIZES.filter((sides) => sides <= 20).map((sides) => <option key={sides} value={sides}>d{sides}</option>)}</select><button disabled={controlsDisabled} type="button" onClick={rollDamage}>Roll damage</button></div>
            </form>
            {targetUnavailable && <p className="play-tool-note">Some targets could not be loaded. Self actions are still available.</p>}
          </section>

        </div>

        <section className="play-tool-card play-spell-actions">
          <h4>Spell Slot Controls</h4>
          <div>{spellLevels.map((level) => <article key={level}><strong>Level {level}</strong><span>{info.spell_slots[level]} available</span><div><button disabled={controlsDisabled || info.spell_slots[level] === 0} type="button" onClick={() => spellAction(level, 'use_spell_slot')}>Use</button><button disabled={controlsDisabled || info.spell_slots[level] >= 99} type="button" onClick={() => spellAction(level, 'restore_spell_slot')}>Restore</button></div></article>)}</div>
        </section>
      </section>

      <section className="play-roll-layout" aria-label="Checks, dice and roll history">
        <section className="play-tool-card"><h4>Ability Checks</h4><div className="play-check-grid">{abilities.map((ability) => { const contribution = abilityContribution(info, ability); return <button disabled={controlsDisabled} key={ability} type="button" onClick={() => makeRoll(`${ability.toUpperCase()} check`, 20, contribution.total)}><strong>{ability.toUpperCase()}</strong><ModifierBreakdown contribution={contribution} /></button>; })}</div></section>
        <section className="play-tool-card play-dice-tray">
          <div className="play-dice-heading"><div><p className="play-eyebrow">Current roll</p><h4>Dice Tray</h4></div>{rollResult && <span>{rollResult.label}</span>}</div>
          <div className="play-dice-ability">
            <select id="dice-ability" aria-label="Ability check" disabled={controlsDisabled} value={diceAbility} onChange={(event) => setDiceAbility(event.target.value as AbilityName | 'none')}>
              <option value="none">No modifier</option>
              {abilities.map((ability) => <option key={ability} value={ability}>{ability.toUpperCase()} ({signed(abilityContribution(info, ability).total)})</option>)}
            </select>
          </div>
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
          <div className="play-dice-grid">{DIE_SIZES.map((sides) => <button className={rollResult?.sides === sides ? 'is-rolling' : ''} aria-pressed={rollResult?.sides === sides} disabled={controlsDisabled} key={sides} type="button" onClick={() => makeRoll(diceAbility === 'none' ? `d${sides}` : `${diceAbility.toUpperCase()} d${sides} check`, sides, diceModifier)}>d{sides}</button>)}</div>
        </section>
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
      <section className="play-effects-layout" aria-label="Character effects">
        <section className="play-tool-card play-effect-card">
          <div className="play-effect-heading"><h4>Statuses</h4><button type="button" className="play-section-edit" aria-label="Edit statuses" disabled={controlsDisabled} onClick={() => setEffectsEditor('statuses')}><FiEdit3 aria-hidden="true" /></button></div>
          {info.statuses.length ? <div className="play-status-list">{info.statuses.map((entry) => <article key={entry.clientId}><strong>{entry.name}</strong><div className="play-effect-modifiers">{abilities.filter((ability) => entry[`${ability}_modifier`] !== 0).map((ability) => { const value = entry[`${ability}_modifier`]; return <span className={value > 0 ? 'is-positive' : 'is-negative'} key={ability}>{ability.toUpperCase()} {signed(value)}</span>; })}</div></article>)}</div> : <p className="play-tool-note">No active statuses.</p>}
        </section>
        <section className="play-tool-card play-effect-card">
          <div className="play-effect-heading"><h4>Passives</h4><button type="button" className="play-section-edit" aria-label="Edit passives" disabled={controlsDisabled} onClick={() => setEffectsEditor('passives')}><FiEdit3 aria-hidden="true" /></button></div>
          {info.skills.length ? <div className="play-skill-actions">{info.skills.map((skill) => <article className="play-passive-entry" key={skill.clientId}><strong>{skill.name}</strong><span>{skill.description}</span><div className="play-effect-modifiers">{abilities.filter((ability) => skill[`${ability}_modifier`] !== 0).map((ability) => { const value = skill[`${ability}_modifier`]; return <span className={value > 0 ? 'is-positive' : 'is-negative'} key={ability}>{ability.toUpperCase()} {signed(value)}</span>; })}</div></article>)}</div> : <p className="play-tool-note">No passives added.</p>}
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
