import { afterEach, expect, it, vi } from 'vitest';
import { positionBadges, positionNames } from '../../src/ui/positionBadges';
import { stubDocument } from './stubDom';

afterEach(() => { vi.unstubAllGlobals(); });

it('labels only the three full-fit positions in primary order', () => {
  stubDocument();
  const badges = positionBadges({ position: 'halfback', extraPositions: ['five-eighth', 'hooker'] });
  expect(badges.querySelector('[data-position-kind="primary"]')?.textContent).toBe('HB');
  expect(Array.from(badges.querySelectorAll('[data-position-kind="extra"]'), n => n.textContent)).toEqual(['5/8', 'HK']);
  expect(positionNames({ position: 'lock', extraPositions: ['five-eighth'] })).toBe('Lock (primary), Five-Eighth');
});
