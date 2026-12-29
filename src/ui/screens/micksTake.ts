// One observation for the coach's result card. Full details stay in Report.
// Choose the subject before the wording so a longer list of lines doesn't win more often.
import type { Fixture, GameState } from '../../core/state';
import { isAttackPreset, isDefencePreset, PRESET_LABEL } from '../../match/league/presets';
import { surnameOf } from '../../match/view/popups';
import type { MatchResult, TeamSheet } from '../../sim/events';
import { PLAYER_ID } from '../../systems/fixtures';
import { cyrb53 } from '../../utils/hash';
import type { readFullTimeLadder } from './fullTimeLadder';
import type { MatchReport } from './matchReport';

type Table = ReturnType<typeof readFullTimeLadder>;
type Subject = { topic: string; lines: string[] };
type Picked = { topic: string; text: string; template: string };
export interface TakeFacts {
  signing?: string;
  fiveEighth?: string;
  pupil?: string;
}

/** Only the actual starter or a verified arrival this season, credited by ID. */
export function scoringPicks(state: GameState, sheet: TeamSheet, result: MatchResult): TakeFacts {
  const facts: TakeFacts = {};
  if (sheet.clubId !== PLAYER_ID) return facts;
  const scorers = new Set(result.events.filter(e => e.teamId === PLAYER_ID && e.kind === 'try').map(e => e.playerId));
  const starter = sheet.roster?.find(p => p.position === 'five-eighth');
  if (starter?.id && scorers.has(starter.id)) facts.fiveEighth = starter.name;
  for (const p of state.squad) {
    if (!scorers.has(p.id)) continue;
    const spells = p.clubHistory?.spells;
    const spell = spells?.[spells.length - 1];
    if (spell && !spell.end && spell.clubId === PLAYER_ID && spell.start.season === state.season &&
        (spell.arrival === 'signing' || spell.arrival === 'transfer')) {
      facts.signing = p.name;
      break;
    }
  }
  return facts;
}

function tableStory(after: Table, before: number): Subject | undefined {
  const { rows, cut, place } = after;
  const us = rows[place - 1], last = rows[cut - 1];
  if (!us?.played || us.clubId !== PLAYER_ID || !last || cut >= rows.length) return;
  const spots = cut === 4 ? 'the four' : cut === 8 ? 'the eight' : 'the top ' + cut;
  const gap = last.points - us.points;
  if (place > cut && gap === 2) return { topic: 'chase', lines: [
    `Still only two points off ${spots}, Coach.`, `Two points between us and ${spots}.`,
    `Just two points shy of ${spots}.`, `Had a look, Coach. Two points off ${spots}.`,
  ] };
  if (place > cut && gap === 0) return { topic: 'tied', lines: [
    `Outside ${spots}, but level on points.`, `Outside ${spots} on a tie-break, Coach.`,
  ] };
  if (place === 1) return { topic: 'top', lines: [
    'Top of the ladder. Take a photo, Coach.', 'Good view from up here at the top.', 'First. Reckon I could get used to that.',
  ] };
  if (before > cut && place <= cut) return { topic: 'crossed', lines: [
    `That puts us in ${spots}, Coach.`, `We’ve cracked ${spots}. How good’s that?`, `Inside ${spots}. Right side of the line.`,
  ] };
  return;
}

function subjects(r: MatchReport, result: MatchResult, table?: Subject): Subject[] {
  const home = r.home.id === PLAYER_ID;
  const side = home ? 'home' : 'away';
  const us = r[side], them = home ? r.away : r.home;
  const margin = us.score - them.score;
  const groups: Subject[] = [];
  const add = (topic: string, ...lines: string[]) => groups.push({ topic, lines });
  const named = (topic: string, name: string | undefined, ...lines: string[]) => {
    const who = surnameOf(name);
    if (who && who !== '—' && who.length <= 16) add(topic, ...lines.map(l => l.replace('@', () => who)));
  };

  const skipper = r.moments?.find(m => m.kind === 'hundred');
  named('century', skipper?.player.name, 'Game 100 for @. Hats off, skip.', 'A hundred games for @. Some knock.');
  named('lesson', r.takeFacts?.pupil, '@ put that lesson to work today.', 'First use of the new skill for @.', 'Saw @ try out that new trick.');
  named('signing', r.takeFacts?.signing, 'New signing @ got over the line.', 'Signed @. Now he’s scoring tries.', 'A try for @. Handy bit of recruiting.');
  const first = r.moments?.find(m => m.kind === 'first');
  if (first && result.events.filter(e => e.kind === 'try' && e.teamId === us.id && e.playerId === first.player.id).length >= 3)
    named('firstHat', first.player.name, 'First career try and a hat-trick for @!', '@ opened his account with a hat-trick!');
  named('first', first?.player.name, 'First career try for @. Frame it.', '@’s first try. He’ll remember that.', 'Keep that ball. First try for @.', 'Career try number one for @.');
  const special = result.whatWon?.specials.find(s => s.side === side && s.byCoach && s.cameOff);
  named('special', special?.player, 'Your call. @ pulled it off.', '@ nailed the special you called.', 'You called it, @ delivered.');
  // Only judged human decisions survive AI play and advantage recalls here.
  const calls = result.whatWon?.coaching?.filter(c => c.side === side && c.paid) ?? [];
  const paid = calls.length;
  named('tryCall', calls.find(c => c.how === 'try')?.player, 'Your call, @’s try. Good pair.', 'You called it. @ crossed.');
  named('breakCall', calls.find(c => c.how === 'line-break')?.player, '@ broke through off your call.', 'Your call put @ through the line.');
  named('offload', calls.find(c => c.how === 'offload')?.player, 'You wanted an offload. @ got it away.', 'Nice offload from @ on your call.');
  if (paid > 0) add('call', 'One of your calls came off, Coach.', 'You picked your moment from the box.',
    ...(paid > 1 ? [`${paid} of your calls came off today.`, `Had ${paid} calls pay off. Good eye, Coach.`] : []));
  named('selection', r.takeFacts?.fiveEighth, '@ crossed from five-eighth.', 'A try from your five-eighth, @.', 'Picked @ at five-eighth. He crossed.');
  const tries = us.tries.find(t => t.marks.length >= 3) ?? us.tries.find(t => t.marks.length === 2);
  if (tries && tries.marks.length >= 3) named('hat', tries.name, 'Hat-trick for @. Keep the ball.', '@ bagged a hat-trick. Fair effort.', 'Three cheers for @’s hat-trick.');
  else named('double', tries?.name, 'A double for @. Handy.', '@ crossed twice. Save those clips.', 'Two tries for @. Nice finish.');
  if (table) groups.push(table);
  if (margin && result.events.some(e => e.kind === 'full-time' && e.detail === 'golden-point')) {
    if (margin > 0) add('extraWin', 'Golden point. I can breathe again.', 'Done it in extras. Never in doubt. Almost.', 'That golden point took years off me.');
    else add('extraLoss', 'Golden point. That one stings.', 'All that way to cop it in extras.', 'Right to golden point. Hard way to lose.');
  }

  const half = result.events.findIndex(e => e.kind === 'half-time');
  // Extra time is also logged as a half-time whistle. Don’t mix the periods.
  if (half >= 0 && !result.events.slice(half + 1).some(e => e.kind === 'half-time')) {
    const early = result.events.slice(0, half).filter(e => e.kind === 'try');
    const late = result.events.slice(half).filter(e => e.kind === 'try');
    if (margin > 0 && early.length && early.every(e => e.teamId === them.id) && late.some(e => e.teamId === us.id))
      add('comeback', 'No tries before the break and we still won.', 'Tryless at oranges. Winners at the bell.', 'Took us till after oranges to cross. Still won.');
    if (early.some(e => e.teamId === them.id) && !late.some(e => e.teamId === them.id))
      add('secondHalf', 'They didn’t cross once after oranges.', 'No tries conceded after the break.', 'Kept them tryless in the second half.');
    const plans = result.planChanges?.filter(p => p.side === side) ?? [];
    const plan = plans[plans.length - 1];
    if (plan?.at === 'half-time' && isAttackPreset(plan.attack) && isDefencePreset(plan.defence)) {
      if (late.some(e => e.teamId === us.id)) add('attack', `We went ${PRESET_LABEL[plan.attack]} at oranges and crossed.`, `A try after the break on ${PRESET_LABEL[plan.attack]}.`);
      if (!late.some(e => e.teamId === them.id)) add('defence', `${PRESET_LABEL[plan.defence]} at oranges. No tries conceded since.`, `No tries past our ${PRESET_LABEL[plan.defence]} after oranges.`);
    }
  }
  if (!result.events.some(e => e.teamId === us.id && e.kind === 'field-goal') &&
      us.goals.taken >= 2 && us.goals.taken === us.goals.made)
    add('kicking', 'Didn’t miss a shot at goal, Coach.', 'Every kick at goal went over.', 'Dead straight with the boot today.', `${us.goals.made} from ${us.goals.taken} off the boot.`);
  if (us.fieldGoals) add('fieldGoal', 'Snuck a field goal in there, too.', 'Love a good drop goal.', 'That field goal’s worth another look.');
  if (them.score === 0 && us.score > 0) add('shutout', 'Kept ’em to zip. That’ll do me.', 'They came for points. Left empty-handed.', 'Put a big duck egg next to their name.', 'A clean sheet. Buy the lads a feed.');
  if (us.score === 0 && them.score > 0) add('blank', 'Can’t win without troubling the scorer.', 'A duck egg. Let’s look at our attack.', 'Plenty to work on with the ball.');
  const errors = result.stats.errors[home ? 0 : 1];
  if (errors >= 3) add('errors', `${errors} errors. Let’s look after the footy.`, `Gave up ${errors} errors. Bit untidy.`, `${errors} errors. Ball’s not a bar of soap.`);
  const breaks = result.events.filter(e => e.teamId === us.id && e.kind === 'break').length;
  if (breaks >= 2) add('breaks', `${breaks} line breaks. We found some daylight.`, `Split their line ${breaks} times today.`, `Punched through ${breaks} times, Coach.`);
  if (margin > 0 && margin <= 4) add('closeWin', 'I’ve got no fingernails left.', 'Tight one. I’ll take it.', 'Just got there. How’s the pulse?', 'A win by a whisker still counts.');
  if (margin < 0 && margin >= -4) add('closeLoss', 'That close. Hurts a bit more, eh?', 'One that got away, Coach.', 'Bugger. We were right there.', 'That’ll keep me awake tonight.');
  if (margin >= 15) add('bigWin', 'Give the scoreboard bloke a spell.', 'That’ll do the points difference some good.', 'Put a bit of daylight between us.');
  if (margin <= -15) add('bigLoss', 'Rough one. Start with the basics.', 'We copped a hiding. Stick together.', 'Long day. Let’s have a look at the tape.');
  // A seeded tie-break can decide an official winner on level scores.
  if (r.headline?.kind === 'win') add('win',
    'Good stuff, Coach. Enjoy this one.', 'That’s a song worth singing.',
    'Go on, give the lads a wrap.', 'Put that one in the good column.',
    'We’ll take that any day of the week.', 'That’ll put a grin on the old boys.',
    'Righto. Who’s leading the song?', 'Nice work. I’ll put the kettle on.',
    'That’s our lot. Good on ’em.', 'Have a smile, Coach. You earned it.',
    'A win for the scrapbook.', 'Let the boys enjoy that one.',
  );
  else if (r.headline?.kind === 'loss') add('loss',
    'Tough one, Coach. Chin up.', 'I’ll get the tea. You get the tape.',
    'Keep the lads together after that.', 'Righto. What would we change?',
    'Take a breath before the team talk.', 'We’ll wear that one together.',
    'Don’t go kicking the bins, Coach.', 'Have a word with the boys, eh?',
    'Not our day. Stick by the lads.', 'Let’s pick one thing to fix first.',
    'Seen better days in the sheds.', 'Reckon we’ll learn a bit from that.',
  );
  else add('draw',
    'Honours even. How do we feel about it?', 'Anyone know half the team song?',
    'Couldn’t split us with a crowbar.', 'Even the scoreboard’s sitting on the fence.',
    'All square. Bit of a funny feeling.', 'Guess we share the last snag.',
    'Call it a tie and put the kettle on.', 'No bragging rights today.',
    'Still waiting for someone to blink.', 'Dead level. Fancy that.',
    'Neither mob got the last laugh.', 'Shake hands and call it square.',
  );
  return groups;
}

/** Per play session, never written into the career or fed back into the sim. */
export function createTakePicker() {
  const recent: Picked[] = [];
  return (r: MatchReport, result: MatchResult, fixture: Fixture, after?: Table, before = 0): string => {
    const table = after && tableStory(after, before);
    const groups = subjects(r, result, table);
    const seed = parseInt(cyrb53([fixture.id, fixture.round, r.home.id, r.away.id, r.home.score, r.away.score].join('|')).slice(-8), 16);
    const options = groups.map(({ topic, lines }) => lines.map((text, i) => ({ topic, text, template: topic + i })));
    // Keep the last two subjects and last eleven templates out if possible,
    // even if different names or numbers would disguise yesterday's wording.
    const fresh = options.map(lines => lines.filter(l => !recent.some(p => p.template === l.template || p.text === l.text)));
    const different = (count: number) => fresh.find(lines => lines.length && !recent.slice(-count).some(p => p.topic === lines[0]!.topic));
    const pool = different(2) ?? different(1) ?? fresh.find(lines => lines.length) ?? options[options.length - 1]!;
    const pick = pool[seed % pool.length]!;
    recent.push(pick);
    if (recent.length > 11) recent.shift();
    return pick.text;
  };
}
