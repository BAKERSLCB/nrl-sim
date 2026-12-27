import { track } from '../../analytics';
import { facilityArt } from '../../art/grounds/facilities';
import { kitPreviewArt } from '../../art/kitPreview';
import { appearanceFor } from '../../art/prototype/player';
import { kitFromColors } from '../../art/match/kit';
import { LOOKS, drawPlayerFrame } from '../../art/match/players';
import { encodeCanvas, portraitDataUrl } from '../../art/portrait';
import { clubReady, localSetupPending, localDemoEnded } from '../../commercial/demo';
import { getEntitlementService } from '../../commercial/entitlements';
import { DEFAULT_PLAYER_COLORS } from '../../config';
import { getState, type GameState } from '../../core/state';
import { FACILITY_CATALOG } from '../../data/facility';
import { overallRating } from '../../data/player';
import { commitFirstChoice, firstChoices, type FirstBuild, type FirstChoice } from '../../prologue/firstDay';
import { salaryDemand } from '../../systems/cap';
import { POSITION_SHORT } from '../../systems/lineup';
import { fmtMoney } from '../../utils/money';
import { reloadApp, setBackLayer } from '../back';
import { coachLine } from '../coachVoice';
import { button, closeModal, el, openModal } from '../dom';
import { buildPaywall, ensurePaywallStyles } from '../screens/paywall';
import { LOCAL_CSS } from './localStyle';

const BENEFIT: Record<FirstBuild['id'], string> = {
  trainingPaddock: 'Run training sessions',
  weightsRoom: 'Build strength',
  canteen: 'Lift morale',
  sponsorBoard: 'Bring in income',
};

function action(label: string, id: string, click: () => void, primary = false) {
  const btn = button(label, click, { class: primary ? 'nrl-btn-primary' : '' });
  btn.setAttribute('data-nrl-local-' + id, '');
  return btn;
}

function clubDetails(initial: GameState) {
  const kit = kitFromColors(initial.league.clubs.find(c => c.id === initial.clubId)?.colors ?? DEFAULT_PLAYER_COLORS, initial.clubId);
  const model = initial.squad[0];
  const preview = kitPreviewArt();
  const jersey = preview && model
    ? preview(appearanceFor(model.appearanceKey ?? model.id, model.position), kit, 1, 'front')
    : encodeCanvas(drawPlayerFrame(kit, LOOKS[0]!, 'idle', 0));
  const name = initial.clubName;
  const ground = initial.groundName || name + ' Oval';
  return { name, ground, jersey, kit };
}

function localPanel(label: string) {
  const root = el('section', { class: 'gf-local', attrs: {
    'data-nrl-local': '', role: 'dialog', 'aria-modal': 'true', 'aria-label': label,
  }});
  const area = el('div', { class: 'gf-local-area' });
  root.append(el('style', { text: LOCAL_CSS }), area);
  return { root, area };
}

/** A Week 2 advance opens the offer over the current club, never on a reload or at full time. */
export function showLocalOffer(): void {
  const state = getState();
  if (!localDemoEnded(state)) return;
  const { name, ground, jersey } = clubDetails(state);
  const { root, area } = localPanel('Unlock the full career');
  ensurePaywallStyles();
  const dismiss = () => { if (root.isConnected) closeModal(); };
  const offer = buildPaywall({
    reason: 'demo', club: { name, ground, jersey, later: dismiss }, devLogin: import.meta.env.DEV,
  }, dismiss);
  area.append(el('div', { class: 'gf-local-panel gf-local-offer' }, offer));
  const release = getEntitlementService().onChange(() => {
    if (!localDemoEnded(getState())) dismiss();
  });
  openModal(root, { fullScreen: true, onRemove: release });
  setBackLayer(root, dismiss);
  offer.querySelector<HTMLElement>('[data-nrl-paywall-buy]')?.focus({ preventScroll: true });
  track('unlock_offer_viewed', { entry: 'demo' });
}

// Keep the pitch visible but ordinary club actions inert until both choices are saved.
export function showFirstDay(): Promise<void> {
  const initial = getState();
  const id = initial.prologue?.runId;
  if (!id || !localSetupPending(initial)) return Promise.resolve();
  const { name, ground, jersey, kit } = clubDetails(initial);
  const { root, area } = localPanel('First day at ' + ground);
  const later = () => reloadApp();
  // System Back steps out of a list, otherwise it is "‹ Careers".
  let stepBack = later;
  const back = () => action('‹ Careers', 'exit', later);
  const done = new Promise<void>(resolve => {
    const release = getEntitlementService().onChange(() => {
      if (!localSetupPending(getState()) && root.isConnected) closeModal();
    });
    openModal(root, { fullScreen: true, onRemove: () => {
      release();
      // A different dialog must not expose the club before setup is complete.
      if (localSetupPending(getState())) later();
      resolve();
    } });
  });
  setBackLayer(root, () => stepBack());
  const error = el('div', { class: 'gf-local-error', attrs: { role: 'alert' } });
  const choose = (quote: FirstChoice) => {
    if (!root.isConnected || getState().prologue?.runId !== id) return;
    const result = commitFirstChoice(quote);
    if (!result.ok) { error.textContent = result.message; return; }
    showGround();
  };

  function card(q: FirstChoice) {
    const build = q.kind === 'build';
    const label = build ? FACILITY_CATALOG[q.id].name : q.player.name;
    const icon = build ? encodeCanvas(facilityArt(q.id, 1).buf) : portraitDataUrl(q.player, kit);
    const detail = build
      ? `${BENEFIT[q.id]} · ${fmtMoney(FACILITY_CATALOG[q.id].upkeep)}/week`
      : `${POSITION_SHORT[q.player.position]} · ${Math.round(overallRating(q.player))} OVR · ${fmtMoney(salaryDemand(q.player))}/season`;
    const btn = action('', q.kind + '-' + q.id, () => choose(q));
    btn.classList.add('gf-local-choice');
    btn.append(el('img', { attrs: { src: icon, alt: '' } }),
      el('div', {}, el('strong', { text: label }), el('small', { text: detail }),
        el('span', { text: (build ? 'Build ' : 'Sign ') + fmtMoney(q.cost) + '  ▸' })));
    return btn;
  }

  function list(mode: FirstChoice['kind']) {
    const s = getState();
    const choices = firstChoices(s);
    const building = mode === 'build';
    const options = building ? choices.builds : choices.signings;
    stepBack = showGround;
    error.textContent = options.length ? '' : 'No affordable choices. Reopen your club to try again.';
    const panel = el('div', { class: 'gf-local-panel' },
      el('div', { class: 'gf-local-title' }, action('‹ Grounds', 'back', showGround),
        el('h2', { text: building ? 'First facility' : 'First signing' }),
        el('b', { class: 'nrl-num', text: fmtMoney(s.money) })),
      error,
      el('div', { class: 'gf-local-options' }, ...options.map(card)),
      el('div', { class: 'gf-local-caption', text: building
        ? 'Pick one. We’ll put it on a free plot. You can move it later.'
        : 'The fee comes out now. The salary counts towards your cap.' }));
    area.replaceChildren(panel);
    panel.querySelector('button')?.focus({ preventScroll: true });
  }

  function showGround() {
    stepBack = later;
    const s = getState();
    const built = s.facilities.find(f => f.id === s.prologue?.firstFacility);
    const signed = s.squad.find(p => p.id === s.prologue?.firstSigning);
    const ready = clubReady(s);
    const line = ready ? `${signed?.name ?? 'The new signing'} is on the books. Pick your nine in Matchday, then hit Play Week for your first trial.`
      : built ? `${FACILITY_CATALOG[built.defId].name}’s up. Now, who gets the first jersey?`
      : signed ? `${signed.name}’s signed. Best give the new bloke somewhere to train or grab a feed.`
      : 'Bit quieter than Reapers Park. Reckon the Academy and the Coach’s Office will fit here one day.';
    const buttons = el('div', { class: 'gf-local-actions' });
    if (!built) buttons.append(action('Build a facility', 'build', () => list('build'), true));
    if (!signed) buttons.append(action('Sign a player', 'sign', () => list('sign'), !!built));
    if (ready) buttons.append(action('Manage my club ▸', 'play-on', () => {
      if (root.isConnected && getState().prologue?.runId === id && clubReady(getState())) closeModal();
    }, true));
    const controls = el('div', { class: 'gf-local-controls' }, coachLine(line, { mood: built || signed ? 'pleased' : 'straight' }), buttons);
    if (!built && !signed) controls.classList.add('gf-local-arrival');
    area.replaceChildren(el('div', { class: 'gf-local-ground' },
      el('div', { class: 'gf-local-strip' },
        el('img', { attrs: { src: jersey, alt: 'Your jersey' } }),
        el('div', {}, el('h2', { text: name }), el('span', { text: ground + ' · Local League' })),
        el('b', { class: 'nrl-num', text: fmtMoney(s.money) }), back()),
      el('div', { class: 'gf-local-bottom' }, controls,
        el('div', { class: 'gf-local-caption', text: ready
          ? 'Your club is saved. Week 1 is free. Unlock to play Week 2.' : 'Build a facility, sign a player and play your first trial for free.' }))));
  }

  showGround();
  return done;
}
