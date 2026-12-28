// The launch demo's two club weeks (#1321): the authored club, then the real
// weekly tick, live match and settlement. No seed or score is pinned, so a
// change to the match engine cannot break these.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callerContext } from '../../src/fx/callerC';
import { sideSheet } from '../../src/match/balance/measure';
import { Commentator } from '../../src/match/view/commentary';
import { demoBlocked } from '../../src/commercial/demo';
import { __setCommercial } from '../../src/commercial/flags';
import { bus } from '../../src/core/events';
import { enableAutosave, flushSaveMeta, loadSlot, save } from '../../src/core/save';
import { getState, loadState, setState } from '../../src/core/state';
import { actionRecord, restoreAction } from '../../src/core/storage/actionJournal';
import { spendSquadPoint } from '../../src/systems/training';
import { LocalSaveStore, setCareerNamespace } from '../../src/core/storage/local';
import { DEVICE_ID_KEY, FINALS_PREFIX, FINALS_RUN_KEY, liveMatchKey, PROLOGUE_KEY, saveMetaKey, slotKey } from '../../src/core/storageKeys';
import { advanceWeek, clearHeldWeek } from '../../src/core/time';
import {
  clearFinals, FINAL_WEEK, FINALS_EVENT, FINALS_KEYS, finalsStage, openFinalsCareer, readFinals, SEMI_WEEK, TRIAL_SEASON, trialOver,
} from '../../src/prologue/finalsTrial';
import { finishFinal, readPrologue, retryFinals, startPrologue, type Prologue } from '../../src/prologue/session';
import { controlledSportingInterval } from '../../src/qa/leagueCareer';
import { advanceWeekAsTapped, registerAllSystems } from '../../src/qa/soak';
import { cardById } from '../../src/data/events';
import { chooseEvent } from '../../src/systems/events';
import { getCurrentFixture } from '../../src/systems/fixtures';
import { leagueCareerStateProblem } from '../../src/systems/leagueEntryValidation';
import { settledMoments } from '../../src/systems/rewardMoments';
import { sortSquad } from '../../src/ui/screens/squad';
import { fiveEighthRemark } from '../../src/ui/screens/matchReport';
import { finalsPrompt, openTrialOver } from '../../src/ui/prologue/finalsGuide';
import type { MemStorage } from '../commercial/memStorage';
import { localStore } from './local';

let storage: MemStorage;
beforeEach(() => { bus.clear(); storage = localStore(); });
afterEach(() => {
  clearHeldWeek();
  setCareerNamespace(null);
  __setCommercial(null);
  bus.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const ok = <T>(r: { ok: true } & T | { ok: false; message: string }): T => { if (!r.ok) throw new Error(r.message); return r; };
const start = (): Prologue => ok(startPrologue(null, 'Sam', false)).run;
async function open(run: Prologue) {
  setCareerNamespace(FINALS_PREFIX);
  loadState(ok(await openFinalsCareer(run)).state);
  bus.clear();
  registerAllSystems();
  return getState();
}
/** Close the page and come back through the title. */
async function reload(run: Prologue) {
  save(getState());
  setCareerNamespace(null);
  const from = readFinals(run).at;
  clearHeldWeek();
  await open(run);
  return from;
}
const own = () => getState().competitions!.instances.find(i => i.season === TRIAL_SEASON
  && i.definition.format.kind === 'league' && i.entrantIds.includes('player'))!;

describe('the finals club (#1321)', () => {
  it('keeps a failed finals choice available and releases its confirmation on pagehide', async () => {
    const run = start(), before = await open(run);
    flushSaveMeta();
    const key = FINALS_PREFIX + slotKey(1), original = storage.getItem(key);
    const choose = () => chooseEvent(before.eventDeck.pending[0]!.id, 0);
    let hide!: () => void;
    const confirm = vi.fn();
    const off = enableAutosave({ win: {
      addEventListener: (type, fn) => { if (type === 'pagehide') hide = () => fn({ isTrusted: true }); },
      removeEventListener: () => {},
    } }, confirm, run.id);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const blockAttemptRead = () => vi.spyOn(storage, 'getItem').mockImplementation(k => {
        if (k === FINALS_RUN_KEY) throw Error('unavailable');
        return storage.map.get(k) ?? null;
      });
      const blocked = blockAttemptRead();
      expect(choose()).toBe(false);
      blocked.mockRestore();
      storage.map.set(FINALS_RUN_KEY, 'replacement');
      expect(choose()).toBe(false);
      storage.map.set(FINALS_RUN_KEY, run.id);
      vi.mocked(storage.setItem).mockImplementationOnce(() => { throw Error('quota'); });
      expect(choose()).toBe(false);
      expect(storage.getItem(key)).toBe(original);
      expect(getState().reputation).toBe(before.reputation);
      expect(confirm).not.toHaveBeenCalled();
      expect(choose()).toBe(true);
      const checkpoint = confirm.mock.calls[0]![0];
      const read = blockAttemptRead();
      expect(() => checkpoint.current()).toThrow('unavailable'); // reaches the Retry device save dialog
      read.mockRestore();
      expect(checkpoint.current()).toBe(true);
      hide();
      expect(checkpoint.current()).toBe(false);
      expect(confirm).toHaveBeenCalledTimes(1);
      await open(run);
      expect(getState().reputation).toBe(before.reputation + 2);
      expect(choose()).toBe(false);
    } finally { off(); warn.mockRestore(); }
  });

  it.each([true, false])('repairs a first answer after a mirror restore without a device key (metadata %s)', async meta => {
    const run = start();
    await open(run);
    flushSaveMeta();
    const device = FINALS_PREFIX + DEVICE_ID_KEY;
    storage.map.delete(device);
    if (!meta) storage.map.delete(FINALS_PREFIX + saveMetaKey(1));
    const snapshot = new Map(storage.map);
    storage = localStore(); // a fresh WebView, with just the files the mirror keeps
    for (const [k, v] of snapshot) storage.map.set(k, v);
    const before = await open(run);
    let record!: ReturnType<typeof actionRecord>;
    const off = enableAutosave({}, saved => { record = actionRecord(saved); }, run.id);
    try { expect(chooseEvent(before.eventDeck.pending[0]!.id, 0)).toBe(true); }
    finally { off(); }
    flushSaveMeta();
    storage.map.clear();
    for (const [k, v] of snapshot) storage.map.set(k, v);
    setCareerNamespace(null);
    const restore = () => restoreAction(new LocalSaveStore(storage, 3), record, () => true);
    storage.map.set(device, 'unrelated');
    expect(restore()).toBe(false);
    storage.map.delete(device);
    expect(restore()).toBe(true);
    expect(storage.getItem(device)).toBe(record.meta.deviceId);
    expect((await open(run)).eventDeck.pending).toEqual([]);
  });

  it('recovers the finals checkpoint for this attempt only, without replaying a decision or settlement', async () => {
    const run = start(), before = await open(run);
    storage.map.set(slotKey(1), 'ordinary career');
    const id = before.eventDeck.pending[0]!.id;
    const key = FINALS_PREFIX + slotKey(1);
    const root = new LocalSaveStore(storage, 3);
    const rewind = (snapshot: Map<string, string>) => {
      storage.map.clear();
      for (const [k, v] of snapshot) storage.map.set(k, v);
      setCareerNamespace(null); // boot, before the title chooses a club
    };
    flushSaveMeta();
    const semi = new Map(storage.map);
    let last!: ReturnType<typeof actionRecord>;
    const track = () => enableAutosave({}, saved => { last = actionRecord(saved, last); }, run.id);
    let off = track();
    try {
      expect(chooseEvent(id, 0)).toBe(true);
      expect(last?.payload).toBe(storage.getItem(key));
      off();
      rewind(semi);
      expect(restoreAction(root, last, () => true)).toBe(true);
      await open(run);
      expect(chooseEvent(id, 0)).toBe(false);
      expect(getState().reputation).toBe(before.reputation + 2);
      off = track();
      const matchKey = FINALS_PREFIX + liveMatchKey(1);
      let kickoff!: Map<string, string>;
      bus.on('match:started', () => {
        flushSaveMeta();
        kickoff = new Map(storage.map);
      });
      controlledSportingInterval(true);
      expect(kickoff.get(matchKey)).toBeTruthy();
      expect(storage.getItem(matchKey)).toBeNull();
      const name = 'Jarrah Ironbark';
      setState({ squad: getState().squad.map(p => p.name === name ? { ...p, unspentPoints: 1 } : p) });
      save(getState());
      flushSaveMeta();
      const final = new Map(storage.map), paid = getState();
      const player = () => getState().squad.find(p => p.name === name)!;
      const { stats, id: playerId } = player();
      expect(spendSquadPoint(playerId, 'speed')).toBe(true);
      expect(last.payload).toBe(storage.getItem(key));
      off();
      rewind(final);
      const restore = () => restoreAction(root, last, () => true);
      storage.map.set(FINALS_RUN_KEY, 'other attempt');
      expect(restore()).toBe(false);
      storage.map.delete(FINALS_RUN_KEY);
      expect(restore()).toBe(false);
      storage.map.set(FINALS_RUN_KEY, run.id);
      storage.map.set(FINALS_PREFIX + liveMatchKey(1), 'parked');
      expect(restore()).toBe(false);
      storage.map.delete(FINALS_PREFIX + liveMatchKey(1));
      expect(restore()).toBe(true);
      expect(restore()).toBe(false);
      rewind(kickoff);
      const old = kickoff.get(matchKey)!;
      storage.map.set(matchKey, JSON.stringify({ ...JSON.parse(old), seed: 123 }));
      expect(restore()).toBe(false);
      storage.map.set(matchKey, old);
      vi.mocked(storage.setItem).mockImplementationOnce(() => { throw Error('quota'); });
      expect(restore).toThrow('quota');
      expect(storage.getItem(matchKey)).toBe(old);
      expect(storage.getItem(key)).toBe(kickoff.get(key));
      expect(restore()).toBe(true);
      expect(storage.getItem(matchKey)).toBeNull();
      await open(run);
      expect(player()).toMatchObject({ unspentPoints: 0, stats: { speed: stats.speed + 1 } });
      expect(getState()).toMatchObject({ week: FINAL_WEEK, money: paid.money, matchIncome: paid.matchIncome });
      expect(storage.getItem(slotKey(1))).toBe('ordinary career');
      expect(storage.writes).not.toContain(slotKey(1));
    } finally { off(); }
  });

  it('is a sound, established Premier club on the eve of a home semi', async () => {
    const run = start(), s = await open(run);
    expect(leagueCareerStateProblem(s)).toBeNull();
    expect([s.season, s.week, s.clubName, s.coachName]).toEqual([TRIAL_SEASON, SEMI_WEEK, 'Redcliffe Reapers', 'Sam']);
    expect(getCurrentFixture(s, 'player')).toMatchObject({ homeId: 'player', awayId: 'rival-thunder' });
    expect(getCurrentFixture(s, 'player')!.result).toBeFalsy();
    expect(s.history.map(h => h.premiership)).toEqual([true, true]);
    expect(s.facilities.length).toBeGreaterThan(6);
    expect(s.squad.length).toBeGreaterThanOrEqual(13);
    expect(s.lineup.starters.every(id => s.squad.some(p => p.id === id && p.injuredWeeks === 0))).toBe(true);
    expect(s.lineup.captain && s.lineup.kicker).toBeTruthy();
    // Nobody is in two clubs, and the coach's old side has not kept its name as a rival.
    const ids = [...s.squad, ...s.freeAgents, ...s.league.clubs.flatMap(c => c.squad ?? [])].map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(s.league.clubs.filter(c => c.name === 'Redcliffe Reapers').map(c => c.id)).toEqual(['player']);
    expect(own().fixtures.filter(f => f.slot! >= SEMI_WEEK && f.status === 'completed')).toEqual([]);
    expect(demoBlocked(s)).toBe(false);
    // Only the checkpoint and the finals club's own keys were written.
    expect([...storage.map.keys()].filter(k => k !== PROLOGUE_KEY && !k.startsWith(FINALS_PREFIX) && !k.includes('commercial'))).toEqual([]);
    expect([...storage.map.keys()].filter(k => k.startsWith(FINALS_PREFIX) && !FINALS_KEYS.includes(k))).toEqual([]);
  });

  it('calls both opening finals from play alone, even after a reload', async () => {
    const run = start();
    await open(run);
    for (const stage of ['semi', 'final']) {
      expect(await reload(run)).toBe(stage);
      const state = getState();
      const fixture = getCurrentFixture(state, state.clubId)!;
      const side = fixture.homeId === state.clubId ? 'home' : 'away';
      const sheets = { home: sideSheet(fixture.homeId, {}), away: sideSheet(fixture.awayId, {}) };
      const scorer = state.squad[0]!;
      scorer.name = 'Finn Marlow';
      scorer.commentaryName = 'turbo';
      scorer.career = { games: 99, tries: 0, tackles: 0, lineBreaks: 0 };
      Object.assign(sheets[side].roster![0]!, { name: scorer.name, id: scorer.id });
      const context = callerContext(state, fixture, { planSide: side }, sheets);
      expect(context).toMatchObject({ names: [], former: false });
      const commentator = new Commentator(5, { home: 'Home', away: 'Away' }, sheets);
      const event = { tick: 1, kind: 'try', text: '', side, playerId: scorer.id } as const;
      for (let tick = 1; tick <= 3; tick++) {
        const play = { ...event, tick };
        const said = commentator.said(play, { home: 4, away: 4 });
        expect(context!.cue(play, commentator, said)).toBeUndefined();
      }
      const payoff = [{ text: 'Play called', important: true, playHit: 'try' }] as const;
      expect(context!.cue(event, commentator, payoff)).toEqual({ payoff: true });
      expect(context!.cue({ ...event, side: side === 'home' ? 'away' : 'home' }, commentator, payoff)).toBeUndefined();
      expect(callerContext(state, { ...fixture, id: 'wrong' }, { planSide: side }, sheets)).toBeUndefined();
      controlledSportingInterval(true);
    }
  });

  it('names players on both finals sheets on dev without calling authored career milestones', async () => {
    vi.stubEnv('VITE_APP_ENV', 'dev');
    vi.stubEnv('VITE_DEV_COMMENTARY', '1');
    const run = start();
    await open(run);
    for (const stage of ['semi', 'final']) {
      expect(await reload(run)).toBe(stage);
      const state = getState();
      const fixture = getCurrentFixture(state, state.clubId)!;
      const side = fixture.homeId === state.clubId ? 'home' : 'away';
      const sheets = { home: sideSheet(fixture.homeId, {}), away: sideSheet(fixture.awayId, {}) };
      const scorer = state.squad.find(p => p.name === 'Jarrah Ironbark')!;
      Object.assign(sheets[side].roster![0]!, { name: scorer.name, id: scorer.id });
      const context = callerContext(state, fixture, { planSide: side, seed: 4 }, sheets)!;
      const commentator = new Commentator(5, { home: 'Home', away: 'Away' }, sheets);
      expect(context.names).toContain('ironbark');
      const kickoff = { tick: 1, kind: 'kickoff', text: '', side } as const;
      const opening = stage === 'semi' ? 'semi' : [fixture.homeId, fixture.awayId].includes('rival-wolves') ? 'wolves' : 'southport';
      expect(context.cue(kickoff, commentator, [])).toEqual({ finals: { side, opening } });
      for (let tick = 2; tick <= 4; tick++) {
        const event = { tick, kind: 'try', text: '', side, playerId: scorer.id } as const;
        expect(context.cue(event, commentator, commentator.said(event, { home: 4, away: 0 }))).toEqual({ name: 'ironbark' });
      }
      controlledSportingInterval(true);
    }
  });

  it('gives a new attempt the same club and its own match', async () => {
    const run = start(), first = await open(run);
    setCareerNamespace(null);
    const second = await open(ok(retryFinals(run)).run);
    expect(second.squad).toEqual(first.squad);
    expect(second.competitions!.instances).toEqual(first.competitions!.instances);
    expect(second.rngSeed).not.toBe(first.rngSeed);
  });

  it('offers a live comparison only while both five-eighths are available and the radio is pending', async () => {
    const state = await open(start());
    const { starter, reserve } = finalsPrompt(state)!.pair!;
    expect([starter.name, reserve.name]).toEqual(['Nash Wingfield', 'Tama Whakarua']);
    expect(state.lineup.starters).toContain(starter.id);
    expect(state.lineup.starters).not.toContain(reserve.id);
    const squad = state.squad.map(p => p === reserve ? { ...p, suspendedWeeks: 1 } : p);
    expect(finalsPrompt({ ...state, squad })?.decision).toBe(true);
    expect(sortSquad([starter, reserve], 'risk')).toEqual([reserve, starter]);
    expect(sortSquad(squad, 'risk')[squad.length - 1]?.id).toBe(reserve.id);
    expect(chooseEvent(state.eventDeck.pending[0]!.id, 0)).toBe(true);
    expect(finalsPrompt(getState())?.pair).toBeUndefined();
  });

  it('only credits the five-eighth on the kick-off sheet for his own plays', () => {
    const sheet = { clubId: 'ours', roster: [{ id: 'a', name: 'Tama', position: 'five-eighth' as const }] };
    const play = { teamId: 'ours', playerId: 'a', player: 'Tama', kind: 'try' as const, t: 3 };
    const others = [{ ...play, playerId: 'b' }, { ...play, teamId: 'theirs' }];
    expect(fiveEighthRemark(sheet, others)).toBeUndefined();
    expect(fiveEighthRemark(sheet, [...others, { ...play, kind: 'tackle' }])).toContain('Tama made 1 tackle');
    const hit = { ...play, kind: 'big-hit' as const };
    expect(fiveEighthRemark(sheet, [hit])).toContain('Tama’s big hit');
    expect(fiveEighthRemark(sheet, [{ ...play, kind: 'tackle' }, hit])).toContain('Tama made 2 tackles');
    expect(fiveEighthRemark(sheet, [{ ...play, kind: 'kick' }, play])).toContain('Tama crossed');
  });

  it('wins through to a grand final, surviving a reload at each step, and pays each week once', async () => {
    const run = start();
    await open(run);
    expect(finalsPrompt(getState())!.pair?.starter.name).toBe('Nash Wingfield');
    expect(await reload(run)).toBe('semi');
    const semi = getState();
    controlledSportingInterval(true);
    const after = getState();
    // A new coach never earned the supporters the club came with, so no milestone card opens here.
    expect(semi.clubLoop.supporters.reached.length).toBeGreaterThan(0);
    expect(settledMoments(semi, after).filter(m => m.id.startsWith('milestone:'))).toEqual([]);
    expect([after.week, finalsStage(after)!.at, trialOver(after)]).toEqual([FINAL_WEEK, 'final', null]);
    expect(['rival-stingrays', 'rival-wolves']).toContain(own().fixtures.find(f => f.slot === FINAL_WEEK && [f.homeId, f.awayId].includes('player'))!
      [getCurrentFixture(after, 'player')!.homeId === 'player' ? 'awayId' : 'homeId']);
    const { money, rngSeed, reputation } = after;
    expect(await reload(run)).toBe('final');
    expect(await reload(run)).toBe('final');
    expect(getState()).toMatchObject({ week: FINAL_WEEK, money, rngSeed, reputation });
    expect(demoBlocked()).toBe(false);
    controlledSportingInterval(true);
    expect(trialOver(getState())).toMatchObject({ scored: 24, conceded: 0, won: true });
    const spent = getState().money;
    expect(await reload(run)).toBe('over');
    expect(getState().money).toBe(spent);
    setCareerNamespace(null);
    const stage = readFinals(run);
    if (stage.at !== 'over') throw new Error('not over');
    const done = ok(finishFinal(run, stage.result)).run;
    expect(finishFinal(run, stage.result).ok).toBe(false);
    expect(ok(readPrologue()).run).toEqual(done);
    expect(done.result).toMatchObject({ won: true });
  });

  it.each([true, false])('loses a grand final it reached and leaves the result standing (semi first: %s)', async semiWon => {
    const run = start();
    await open(run);
    controlledSportingInterval(semiWon);
    if (semiWon) controlledSportingInterval(false);
    expect(trialOver(getState())).toMatchObject({ scored: 0, conceded: 24, won: false, ...(semiWon ? {} : { semi: true }) });
    expect(finalsPrompt(getState())).toBeNull();
    expect(await reload(run)).toBe('over');
  });

  it('leaves a lost semi through Save & quit with no intermediate replay or confirmation', async () => {
    storage.setItem(slotKey(1), '{"mine":true}');
    storage.setItem(liveMatchKey(1), 'my match');
    const run = start();
    await open(run);
    controlledSportingInterval(false);
    const quit = vi.fn();
    bus.on('ui:openScreen', quit);
    openTrialOver();
    expect(quit).toHaveBeenCalledWith({ id: 'quit' });
    save(getState());
    setCareerNamespace(null);
    expect(readFinals(run)).toMatchObject({ at: 'over', result: { semi: true, won: false } });
    expect(storage.getItem(slotKey(1))).toBe('{"mine":true}');
    expect(storage.getItem(liveMatchKey(1))).toBe('my match');
  });

  it('builds again when the page closed before the run was marked, and says so when storage refuses', async () => {
    const run = start();
    await open(run);
    storage.map.delete(FINALS_RUN_KEY);
    setCareerNamespace(null);
    expect(readFinals(run).at).toBe('fresh');
    expect(finalsStage(await open(run))!.at).toBe('semi');
    clearFinals(storage);
    vi.mocked(storage.setItem).mockImplementation(() => { throw new Error('full'); });
    expect((await openFinalsCareer(run)).ok).toBe(false);
  });

  it('calls a damaged club unreadable, never finished', async () => {
    const run = start();
    await open(run);
    storage.map.set(FINALS_PREFIX + slotKey(1), '{');
    setCareerNamespace(null);
    expect(readFinals(run).at).toBe('unreadable');
  });

  it.each([0, 1])('has one club event waiting, and its answer counts once (choice %s)', async index => {
    const run = start(), before = await open(run);
    expect(before.eventDeck.pending.map(e => e.cardId)).toEqual([FINALS_EVENT]);
    const { id } = before.eventDeck.pending[0]!;
    const marked = { ...before.settings, hintsSeen: ['finals-squad', 'finals-side'] };
    expect(finalsPrompt({ ...before, settings: marked })!.decision).toBe(true);
    expect(chooseEvent(id, index)).toBe(true);
    const facts = () => { const s = getState(); return [s.reputation, s.boardPatience, s.squad.map(p => p.morale), s.eventDeck]; };
    const after = facts();
    if (index === 0) expect(getState().reputation).toBe(before.reputation + 2);
    else expect(getState().squad.map(p => p.morale)).toEqual(before.squad.map(p => p.morale + 7));
    expect(finalsPrompt({ ...getState(), settings: marked })!.decision).toBeUndefined();
    expect(chooseEvent(id, index)).toBe(false);
    await reload(run);
    expect(chooseEvent(id, 1 - index)).toBe(false);
    expect(facts()).toEqual(after);
  });

  it('takes the default for an unanswered event by the semi, and draws no other', async () => {
    const run = start(), { reputation } = await open(run);
    const news: string[] = [];
    bus.on('ui:notify', n => { news.push(n.text); });
    controlledSportingInterval(true);
    expect(getState().eventDeck.pending).toEqual([]);
    expect(news.filter(n => n.includes('No answer, so:'))).toHaveLength(1);
    expect(cardById(FINALS_EVENT)!.defaultChoice).toBe(0);
    expect(getState().reputation).toBeGreaterThanOrEqual(reputation);
    controlledSportingInterval(true);
    expect(getState().eventDeck.pending).toEqual([]);
  });

  it('promises BIFF in the semi, leaves the final and every career on the ordinary odds', async () => {
    const mode = () => {
      let seen: string | undefined;
      const off = bus.on('match:started', m => { seen = m.live.scuffles?.mode; });
      advanceWeek();
      off();
      return seen;
    };
    const run = start();
    await open(run);
    expect(mode()).toBe('certain');
    clearHeldWeek();
    setCareerNamespace(null);
    await open(run);
    controlledSportingInterval(true);
    expect(mode()).toBe('occasional');
    // The same club in an ordinary slot gets no special treatment.
    clearHeldWeek();
    setCareerNamespace(null);
    const semi = await open(ok(retryFinals(run)).run);
    setCareerNamespace(null);
    __setCommercial(false); // An unowned career would stop at the demo gate instead of kicking off.
    loadState(semi);
    expect(mode()).toBe('occasional');
  }, 30_000);

  it('plays the semi on the real match engine and resumes a held week as the same match', async () => {
    const run = start();
    await open(run);
    let first = 0;
    const off = bus.on('match:started', m => { first = m.live.seed; });
    advanceWeek();
    off();
    expect(getState().week).toBe(SEMI_WEEK);
    // Closed mid-match: the save is still the week's start.
    clearHeldWeek();
    setCareerNamespace(null);
    await open(run);
    let again = 0;
    const offAgain = bus.on('match:started', m => { again = m.live.seed; });
    advanceWeekAsTapped({ playerAiCoach: true });
    offAgain();
    expect(again).toBe(first);
    const stage = finalsStage(getState())!;
    expect(getState().week).toBe(FINAL_WEEK);
    expect(own().fixtures.filter(f => f.slot === SEMI_WEEK && f.status === 'completed')).toHaveLength(2);
    expect(['final', 'over']).toContain(stage.at);
    expect(loadSlot(1).status).toBe('ok');
  }, 30_000);
});
