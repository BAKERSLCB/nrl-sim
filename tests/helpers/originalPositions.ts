import { onTestFinished } from 'vitest';
import { POSITION_RULES } from '../../src/data/positions';
import { FIT } from '../../src/systems/lineup';

/** Recreate the single-position squads used by historical fingerprints and
 * fixtures that depend on a particular match event. Keep the original
 * assertions and the real selection, match and save paths in those tests. */
export function originalPositions(): void {
  const previous = { ...POSITION_RULES };
  POSITION_RULES.drawExtras = false;
  POSITION_RULES.primaryFirst = false;
  const related = FIT.related;
  FIT.related = .92;
  onTestFinished(() => {
    FIT.related = related;
    Object.assign(POSITION_RULES, previous);
  });
}
