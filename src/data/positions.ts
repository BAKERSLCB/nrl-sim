import type { Player, Position } from '../core/state';
import { makeRng, type Rng } from '../utils/rng';

export type PlayerRole = Pick<Player, 'position' | 'learnedProp' | 'extraPositions'>;
export const MAX_POSITIONS = 3;

/** Tuning for reproducing the original single-position draw and selection order. */
export const POSITION_RULES = {
  drawExtras: 1,
  primaryFirst: 1,
  fit: { same: 1, related: 0.95, unrelated: 0.8 },
};

/** Conditional on having an extra position. Both draws use the primary row. */
export const POSITION_WEIGHTS: Readonly<Record<Position, readonly (readonly [Position, number])[]>> = {
  fullback: [['winger',40], ['centre',30], ['five-eighth',25], ['halfback',5]],
  winger: [['centre',55], ['fullback',30], ['second-row',10], ['five-eighth',5]],
  centre: [['winger',40], ['second-row',30], ['fullback',20], ['five-eighth',10]],
  'five-eighth': [['halfback',40], ['fullback',30], ['centre',20], ['lock',10]],
  halfback: [['five-eighth',55], ['hooker',25], ['fullback',15], ['lock',5]],
  hooker: [['lock',40], ['halfback',35], ['five-eighth',15], ['prop',10]],
  prop: [['second-row',50], ['lock',40], ['hooker',8], ['centre',2]],
  'second-row': [['lock',40], ['prop',30], ['centre',25], ['five-eighth',5]],
  lock: [['second-row',40], ['prop',30], ['hooker',20], ['five-eighth',10]],
};

export function drawPositions(position: Position, rng: Pick<Rng, 'int'>): Position[] {
  const roll = rng.int(1, 100);
  const count = roll <= 60 ? 0 : roll <= 95 ? 1 : 2;
  const pool = [...POSITION_WEIGHTS[position]];
  const result: Position[] = [];
  while (result.length < count) {
    let ticket = rng.int(1, pool.reduce((sum, [, weight]) => sum + weight, 0));
    const index = pool.findIndex(([, weight]) => (ticket -= weight) <= 0);
    result.push(pool.splice(index, 1)[0]![0]);
  }
  return result;
}

/** Use a separate stream so adding eligibility never changes a career's next draw. */
export function startingPositions(id: string, position: Position): Pick<Player, 'extraPositions'> {
  if (!POSITION_RULES.drawExtras) return {};
  let seed = 2166136261;
  for (const ch of 'roles:' + id) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const extraPositions = drawPositions(position, makeRng(seed));
  return extraPositions.length ? { extraPositions } : {};
}

export function fullPositions(p: PlayerRole): Position[] {
  const roles = [p.position, ...(p.extraPositions ?? [])];
  if (p.learnedProp) roles.push('prop');
  return roles;
}

export function validExtraPositions(p: { position?: unknown; extraPositions?: unknown; learnedProp?: unknown }): boolean {
  const roles = p.extraPositions;
  if (roles === undefined) return true; // Old saves and specialists.
  if (!Array.isArray(roles) || roles.length >= MAX_POSITIONS
    || !roles.every(role => typeof role === 'string' && Object.prototype.hasOwnProperty.call(POSITION_WEIGHTS, role))) return false;
  const all = [p.position, ...roles, ...(p.learnedProp ? ['prop'] : [])];
  return all.length <= MAX_POSITIONS && new Set(all).size === all.length;
}
