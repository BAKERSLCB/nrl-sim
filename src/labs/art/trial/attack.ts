import { inPlay, MID_Y } from '../../../match/core/field';
import type { PlayerSnap, Side, Snapshot } from '../../../match/core/snapshot';
import { inPassWindow } from '../../../match/league/tactics';
import { screenHeading } from '../../../match/view/screenFacing';
import { tiredLevel } from '../../../match/view/playerPicture';
import type { Signals } from '../../../match/view/support';
import type { Uniform } from './frame';
import type { PitchPicture } from './pose';

export type CarrySignal = 'brace' | 'surge' | 'scan' | 'scanBack' | 'offer' | 'offerBack' | 'sweep';
type Runners = Record<Side, ReadonlyMap<string, Pick<Uniform, 'runner'>>>;
type Pair = { carrier: PlayerSnap; style: 'grind' | 'expansive'; support?: PlayerSnap };

function striding(p: PlayerSnap, dir: number): p is PlayerSnap & { who: string } {
  return !!p.freeRun && !!p.who && !tiredLevel(p) && p.pose === 'run' && p.speed >= 3 && p.headX * dir > .35 && inPlay(p) &&
    !p.absent && !p.binned && !p.interchanging && !p.blown && !p.step && !p.fall && !p.miss && !p.dummyBite && !p.kick;
}

/** A plan has to be visible on the grass. Pick at most one real support
 * runner, from the men in the game right now, without assigning a run. */
export function runningPair(s: Snapshot, cast: Runners, read?: Signals): Pair | undefined {
  const { openRun, ball, players } = s;
  const h = ball.holder;
  if (!openRun?.style || openRun.through || !h || h.side !== s.attacking || s.phase?.kind !== 'play' ||
      s.passCall || s.setPlay || s.dummyPass || s.interception || s.contact || ball.flight) return;
  const { style, dir } = openRun;
  const carrier = players.find(p => p.side === h.side && p.slot === h.slot);
  if (!carrier || !striding(carrier, dir) || carrier.caughtTick === undefined || s.tick - carrier.caughtTick < 4) return;
  const team = cast[h.side];
  const role = team.get(carrier.who)?.runner;
  const channel = Math.abs(carrier.y - MID_Y);
  if (style === 'expansive') {
    // He can check a wide runner even when covered. Only the real overlap
    // signal lets that man put a hand up. A wing in possession can go alone.
    let support: PlayerSnap | undefined;
    let widest = 0;
    for (const p of players) {
      if (p === carrier || p.side !== h.side || p.speed < 4 || !striding(p, dir) || team.get(p.who)?.runner !== 'back') continue;
      const width = Math.abs(p.y - carrier.y);
      if (width < 5 || !inPassWindow((carrier.x - p.x) * dir, width) || Math.abs(p.y - MID_Y) <= channel) continue;
      if (p === read?.ask) { support = p; break; }
      if (width > widest) { support = p; widest = width; }
    }
    if (!support && !(role === 'back' && channel > 11 && carrier.speed >= 5)) return;
    return { style, carrier, ...(support && { support }) };
  }
  if (role !== 'forward' || channel > 19) return;
  let line = false;
  let support: PlayerSnap | undefined;
  let best = 10 ** 2;
  for (const p of players) {
    if (p === carrier) continue;
    const ahead = (p.x - carrier.x) * dir, width = Math.abs(p.y - carrier.y);
    if (p.side !== h.side) {
      if (p.freeRun && !p.absent && !p.binned && !p.interchanging && ahead > 0 && ahead <= 11 && width < 4) line = true;
    } else if (width <= 7 && inPassWindow(-ahead, width) && striding(p, dir) && team.has(p.who)) {
      const distance = ahead * ahead + width * width;
      if (distance < best) { support = p; best = distance; }
    }
  }
  return line ? { style, carrier, ...(support && { support }) } : undefined;
}

export function attackPicture(p: PitchPicture, player: PlayerSnap, pair: Pair, screenDir: number): PitchPicture {
  const holding = player === pair.carrier;
  if ((!holding && player !== pair.support) || p.possession !== holding || p.action !== (holding ? 'carry' : 'run') ||
      (p.strideFrame ?? -1) < 0 || p.tired || (p.movement && p.movement !== 'drive') || p.stop || p.jink !== undefined || p.gesture || p.response ||
      p.stand || p.ruck || p.jump || p.who !== player.who) return p;
  if (pair.style === 'grind') return p.signal ? p : { ...p, signal: holding ? 'brace' : 'surge' };
  if (p.signal && (holding || (p.signal !== 'ask' && p.signal !== 'askBack'))) return p;
  if (!pair.support || (!holding && !p.signal)) return { ...p, signal: 'sweep' };
  const other = holding ? pair.support : pair.carrier;
  const x = screenHeading(other.x - player.x, other.y - player.y, screenDir).x;
  const behind = Math.abs(x) > .2 && (x < 0) !== p.left;
  return { ...p, signal: holding ? behind ? 'scanBack' : 'scan' : behind ? 'offerBack' : 'offer' };
}
