import { onTestFinished, vi } from 'vitest';
import * as roles from '../../src/data/positions';
import { FIT } from '../../src/systems/lineup';

/** Recreate the single-position squads used by historical fingerprints and
 * fixtures that depend on a particular match event. Keep the original
 * assertions and the real selection, match and save paths in those tests. */
export function originalPositions(): void {
  const draw = vi.spyOn(roles, 'startingPositions').mockReturnValue({});
  const related = FIT.related;
  FIT.related = .92;
  onTestFinished(() => {
    FIT.related = related;
    draw.mockRestore();
  });
}
