import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setKitPreviewArt } from '../../src/art/kitPreview';
import { buildKit, KIT_PATTERNS, kitDesignFor, kitFromColors, kitFromDesign, setKitDesign } from '../../src/art/match/kit';
import { resolveKits } from '../../src/art/match/kitClash';
import type { PortraitEncoder } from '../../src/art/portrait';
import { appearanceFor } from '../../src/art/prototype/player';
import { bus } from '../../src/core/events';
import { exportSave, importSave } from '../../src/core/save';
import { getState, loadState } from '../../src/core/state';
import { drawFrame, matchCast, uniform } from '../../src/labs/art/trial/frame';
import { kitPreviewRenderer } from '../../src/labs/art/trial/kitPreview';
import { resolveLineup } from '../../src/systems/lineup';
import { lineupAbsences } from '../../src/systems/playerAvailability';
import { playerMatchSheet } from '../../src/systems/playerMatchSheet';
import { prepareLeagueCareer } from '../../src/systems/leagueCareerSetup';
import { closeScreen } from '../../src/ui/dom';
import { clubColors, openKitDesigner, startingDesign, syncKitDesign } from '../../src/ui/screens/kit';
import { stubDocument, type StubNode } from '../ui/stubDom';

const digest: PortraitEncoder = image => createHash('sha256').update(image.data).digest('hex');

describe('match kit previews (#1415)', () => {
  it.each([44, 88] as const)('distinguishes each pattern on light and dark shirts at %i px', size => {
    const render = kitPreviewRenderer(size, digest);
    const look = appearanceFor('forward', 'prop');
    for (const [shirt, trim] of [[0xffffff, 0x2e6fd8], [0x1a1a2e, 0xf4d03f]] as const) {
      const fronts = KIT_PATTERNS.map(p => render(look, buildKit(shirt, trim, p), 10, 'front'));
      expect(new Set(fronts).size).toBe(KIT_PATTERNS.length);
      const kit = buildKit(shirt, trim, 'hoops');
      expect(render(look, kit, 10, 'back')).not.toBe(render(look, kit, 11, 'back'));
    }
  });

  it('keeps empty arms behind his body from the back', () => {
    const plain = buildKit(0x16a0b8, 0x1a1a2e, 'plain');
    for (const position of ['prop', 'halfback', 'winger'] as const) {
      const player = uniform('home', 'x', plain, appearanceFor('forward', position));
      const b = drawFrame(player, { who: 'x', action: 'idle', frame: 0, strideFrame: -1, facing: 'back', left: false, possession: false }, 0, 88);
      // Shirt either side of the spine, across the shoulder blades.
      let near = 0, far = 0;
      for (let y = 34; y < 42; y++) for (let x = 0; x < b.w; x++) {
        const { color, alpha } = b.get(x, y);
        const teal = (color & 255) > 100 && (color & 255) > 2 * (color >> 16);
        if (alpha && teal) x < 39.5 ? near++ : far++;
      }
      // The sleeve used to take about a tenth of the shirt from the near side.
      expect(near / far, position).toBeGreaterThan(0.93);

      // Folded arms are in front of him, so none of the skin shows on the middle of his shirt.
      const folded = drawFrame(player, { who: 'x', action: 'armsFolded', frame: 0, strideFrame: -1, facing: 'back', left: false, possession: false }, 0, 88);
      let skin = 0;
      for (let y = 36; y < 46; y++) for (let x = 32; x < 46; x++) {
        const { color } = folded.get(x, y);
        if ((color >> 16) > (color & 255) + 25) skin++;
      }
      expect(skin, position).toBe(0);
    }
  });

  it('changes only the ball when the dummy half picks it up from behind', () => {
    const player = uniform('home', 'x', buildKit(0x16a0b8, 0x1a1a2e, 'plain'), appearanceFor('forward', 'hooker'));
    for (const left of [false, true]) {
      const draw = (possession: boolean) => drawFrame(player,
        { who: 'x', action: 'dummyHalf', frame: 0, strideFrame: -1, facing: 'back', left, possession }, 0, 88);
      const empty = draw(false), held = draw(true);
      const rows = new Set<number>();
      for (let y = 0; y < held.h; y++) for (let x = 0; x < held.w; x++) {
        const a = empty.get(x, y), b = held.get(x, y);
        if (a.color !== b.color || a.alpha !== b.alpha) rows.add(y);
      }
      expect(rows.size).toBeGreaterThan(0);
      // The ball is on the turf. His shoulder and arm above it must not move.
      expect(Math.min(...rows)).toBeGreaterThan(60);
    }
  });

  afterEach(() => {
    closeScreen();
    setKitPreviewArt();
    setKitDesign('player', null);
    bus.clear();
    vi.unstubAllGlobals();
  });

  it('leaves a career with no custom design on its existing derived strips', async () => {
    const s = await prepareLeagueCareer({ clubName: 'Bluewater', seed: 552321272 });
    delete s.kit;
    const original = clubColors(s);
    const reload = importSave(exportSave(s));
    if (!reload.ok) throw Error(reload.message);
    syncKitDesign(reload.state);
    const draft = startingDesign(reload.state);
    for (const alt of [false, true]) {
      expect(kitFromDesign(original[0], draft, alt)).toEqual(kitFromColors(original, s.clubId, alt));
    }
    expect(reload.state.kit).toBeUndefined();
    expect(kitDesignFor(s.clubId)).toBeUndefined();
  });

  it('keeps drafts local and matches both views of the reloaded fixture, including a forced alternate', async () => {
    stubDocument();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    setKitPreviewArt(kitPreviewRenderer(88, digest));
    const state = await prepareLeagueCareer({
      clubName: 'Bluewater', seed: 552321272, colors: ['#1a1a2e', '#f4d03f'], cardWeek: false,
    });
    // Put the highest-rated player on the bench so both digits have to survive the round trip.
    const { starters, bench } = state.lineup;
    [starters[8], bench[0]] = [bench[0]!, starters[8]!];
    loadState(state);
    syncKitDesign(state);
    bus.on('state:changed', syncKitDesign);
    const open = () => openKitDesigner() as unknown as StubNode;
    const images = (root: StubNode) => root.querySelectorAll('.nrl-kit-chibi').map(n => n.attrs.src);
    const first = open();
    const original = images(first);
    first.querySelector('[data-kit-pattern="hoops"]')!.click();
    expect(images(first)).not.toEqual(original);
    closeScreen();
    expect(kitDesignFor(state.clubId)).toBeUndefined();

    const draft = open();
    expect(images(draft)).toEqual(original);
    draft.querySelector('[data-kit-pattern="v"]')!.click();
    draft.querySelector('[data-kit-alt-jersey="#ffffff"]')!.click();
    draft.querySelector('[data-kit-alt-trim="#2e6fd8"]')!.click();
    draft.querySelector('[data-kit-alt-pattern="hoops"]')!.click();
    const saved = images(draft);
    draft.querySelector('.nrl-kit-save')!.click();
    const reload = importSave(exportSave(getState()));
    if (!reload.ok) throw Error(reload.message);
    loadState(reload.state);
    syncKitDesign(reload.state);
    expect(images(open())).toEqual(saved);

    const s = getState();
    const absent = lineupAbsences(s);
    const us = playerMatchSheet(s, resolveLineup(s.lineup, s.squad, absent), absent);
    const rival = { ...us, clubId: 'same-colours', name: 'Rival' };
    const opponent = kitFromColors(rival.colors, rival.clubId);
    const choice = resolveKits(rival, us);
    expect(choice.awayStrip).toBe('alt');
    expect(choice.home).toEqual(opponent);
    expect(choice.ringStyles).toEqual({ home: 'solid', away: 'dashed' });
    const who = us.bench![0]!.id!;
    const home = matchCast({ home: us, away: rival }, s).home.get(who)!;
    const away = matchCast({ home: rival, away: us }, s).away.get(who)!;
    expect(home.look.number).toBe(10);
    expect(home.kit.pattern).toBe('v');
    expect(away.kit.pattern).toBe('hoops');
    expect(saved).toEqual([home, away].flatMap(person => (['front', 'back'] as const).map(facing =>
      digest(drawFrame(person, { who, action: 'idle', frame: 0, strideFrame: -1, facing, left: false, possession: false }, 0, 88)))));
    expect(kitFromColors(us.colors, us.clubId)).toEqual(home.kit);
  });
});
