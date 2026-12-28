// The same bloke after a try, a mistake and a held-up call (#2030).
// Only dress an existing reaction. Its owner, feet and deadline belong to the match.
import { hashString } from '../../../art/match/kit';
import type { Position } from '../../../core/state';
import type { PlayerSnap, Snapshot } from '../../../match/core/snapshot';
import { REACT_HOLD_TICKS, tiredLevel } from '../../../match/view/playerPicture';
import type { CarryPose } from '../chibi/carry';
import { sum, type P } from '../chibi/ink';
import type { PitchPicture } from './pose';

export type ReactionStyle = 'arms' | 'chest';

/** Pick once per fixture, including the bench. A tactical shirt isn't a player's identity. */
export function reactionStyle(who: string, position: Position, captain: boolean, age?: number): ReactionStyle {
  if (captain || (age !== undefined && age >= 30)) return 'chest';
  if (age !== undefined && age <= 21) return 'arms';
  const outside = position === 'winger' || position === 'centre' || position === 'fullback';
  const pick = (hashString(who + '/reaction') >>> 8) % 3;
  return pick === 0 || (outside && pick === 1) ? 'arms' : 'chest';
}

export function personalReaction(p: PitchPicture, player: PlayerSnap, s: Snapshot, style: ReactionStyle): PitchPicture {
  const phase = s.phase;
  if (!phase || s.clock?.finished || s.contact || p.possession || p.who !== player.who ||
      player.binned || player.absent || player.interchanging || player.miss || player.fall ||
      player.kick || player.goalKick || player.step || p.ruck || p.stop || p.lookUp || p.stand ||
      (s.ball.holder?.side === player.side && s.ball.holder.slot === player.slot)) return p;
  const response = tiredLevel(player) === 2 ? 'nod' : style;
  // The scorer keeps his own eight celebrations. Mates still running in keep running.
  if (phase.kind === 'try' && player.tryTick === undefined && player.celebrationTick === phase.since &&
      phase.since <= s.tick && s.ball.holder?.side === player.side &&
      (p.action === 'celebrate' || p.action === 'fistPump' || p.action === 'point' || p.action === 'kneeSlide')) {
    // Beyond the four mates running in, the shared picture also picks from the scorer's
    // cheers. Stand the slider up and restore the ordinary loop, not its held final frame.
    const action = p.action === 'point' || p.action === 'kneeSlide' ? 'celebrate' : p.action;
    const frame = p.action === 'kneeSlide' ? Math.floor((s.tick - phase.since) / 3 + player.slot) % 6 : p.frame;
    return { ...p, action, frame, response, ...(response !== 'arms' && { lift: 0 }) };
  }
  // The shared picture already gives way to a pass, catch or nearby opponent.
  if ((phase.kind === 'scrum' || phase.kind === 'play') && player.react === 'error' &&
      player.reactTick !== undefined && p.action === 'handsOnHead') {
    const age = s.tick - player.reactTick;
    if (age >= 0 && age < REACT_HOLD_TICKS) return { ...p, response, frame: Math.floor(age * 3 / REACT_HOLD_TICKS) };
  }
  // savePicture has checked the named defender, release and restart window.
  if (p.signal === 'saveLift' || p.signal === 'saveFist' || p.signal === 'saveDrop') return { ...p, response };
  return p;
}

/** The try and running rigs put the near wrist on opposite sides of the shirt. */
function arm(limb: CarryPose['carry'], wrist: P, out: number) {
  const [x, y] = limb.shoulder;
  limb.elbow = [(x + wrist[0]) / 2 + out, (y + wrist[1]) / 2 + 4];
  limb.wrist = wrist;
}

export function reactionPose(q: CarryPose, p: PitchPicture) {
  const error = p.action === 'handsOnHead';
  const save = !!p.signal;
  const peak = error ? [1, .7, 0][p.frame]! : save ? p.signal === 'saveFist' ? 1 : p.signal === 'saveLift' ? .5 : .2
    : [.1, .65, 1, 1, .65, .25][p.frame]!;
  const near = q.carry, far = q.free;
  const side = near.shoulder[0] < far.shoulder[0] ? -1 : 1;
  const wide = p.response === 'arms';
  const dip = error || p.response === 'nod' ? 7 * peak : -3 * peak;
  q.face = sum(q.neck, 3, -22 + dip);
  q.face[1] = Math.max(35, q.face[1]);
  q.headAngle = dip * 2;
  q.mouth = error ? wide ? 'parted' : 'closed' : wide ? 'smile' : 'smirk';
  q.nearHand = q.farHand = 'fist';
  q.nearAngle = q.freeAngle = 170;
  if (p.response === 'nod') {
    // Spent legs. A dip of the chin without the arm drive or jump.
    arm(near, sum(near.shoulder, side * 5, 30), side * 3);
    arm(far, sum(far.shoulder, -side * 5, 30), -side * 3);
  } else if (wide) {
    // Hands high on a win. Hold both temples after a spill, then look up.
    const span = error ? 25 : 41;
    const y = error ? -15 - 8 * peak : 14 - 45 * peak;
    arm(near, sum(q.neck, side * span, y), side * 10);
    arm(far, sum(q.neck, -side * span, y), -side * 10);
    if (!save) q.nearHand = q.farHand = 'palm';
    q.nearAngle = q.freeAngle = save ? 0 : -90;
  } else {
    // A fist to the badge, or elbows out and hands at the hips.
    const back = p.facing === 'back';
    arm(near, error ? sum(q.hip, side * 16, -5)
      : sum(q.neck, side * (back ? 34 : 27 - 21 * peak), 24 - (back ? 32 : 10) * peak), side * 12);
    arm(far, sum(q.hip, -side * 16, -5), -side * 12);
    if (!error) q.nearAngle = side * 55;
  }
}
