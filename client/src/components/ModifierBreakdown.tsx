import type { AbilityContribution } from './playTools';
import { signed } from './playTools';

export default function ModifierBreakdown({ contribution }: { contribution: AbilityContribution }) {
  const effect = contribution.status + contribution.passive;
  const valueTone = (value: number) => value > 0 ? 'is-positive' : value < 0 ? 'is-negative' : 'is-neutral';
  return (
    <span className="modifier-breakdown" aria-label={`Base ${signed(contribution.base)}, items ${signed(contribution.item)}, statuses ${signed(contribution.status)}, passives ${signed(contribution.passive)}`}>
      <span className={`modifier-total ${valueTone(contribution.total)}`}><small>Total</small><strong>{signed(contribution.total)}</strong></span>
      <span className="modifier-parts">
        <span className={`modifier-source modifier-base ${valueTone(contribution.base)}`}>Base {signed(contribution.base)}</span>
        <span className={`modifier-source modifier-effect ${valueTone(effect)}`}>Effect {signed(effect)}</span>
        <span className={`modifier-source modifier-item ${valueTone(contribution.item)}`}>Item {signed(contribution.item)}</span>
      </span>
    </span>
  );
}
