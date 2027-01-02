import { onTestFinished } from 'vitest';
import { POSITION_RULES } from '../../src/data/positions';

/** Recreate the single-position squads used by historical fingerprints and
 * fixtures that depend on a particular match event. Keep the original
 * assertions and the real selection, match and save paths in those tests. */
export function originalPositions(): void {
  const { drawExtras, primaryFirst, fit } = POSITION_RULES;
  const { related } = fit;
  POSITION_RULES.drawExtras = 0;
  POSITION_RULES.primaryFirst = 0;
  fit.related = .92;
  onTestFinished(() => {
    fit.related = related;
    Object.assign(POSITION_RULES, { drawExtras, primaryFirst });
  });
}
