import type { AbilityContribution } from './playTools';
import { signed } from './playTools';

export default function ModifierBreakdown({ contribution }: { contribution: AbilityContribution }) {
  const effect = contribution.status + contribution.passive;
  return (
    <span className="modifier-breakdown" aria-label={`Base ${signed(contribution.base)}, items ${signed(contribution.item)}, statuses ${signed(contribution.status)}, passives ${signed(contribution.passive)}`}>
      {contribution.item !== 0 && <span className="modifier-source modifier-item">Item {signed(contribution.item)}</span>}
      {effect !== 0 && <span className="modifier-source modifier-effect">Effect {signed(effect)}</span>}
    </span>
  );
}
