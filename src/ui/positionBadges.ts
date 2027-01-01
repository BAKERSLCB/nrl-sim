import { positionLabel, POSITION_SHORT } from '../data/player';
import { fullPositions, type PlayerRole } from '../data/positions';
import { el } from './dom';

export function positionNames(p: PlayerRole): string {
  return fullPositions(p).map((role, i) => positionLabel(role)
    + (i === 0 ? ' (primary)' : role === 'prop' && p.learnedProp ? ' (learned)' : '')).join(', ');
}

/** These badges always mean full fit. The shirt on the pitch is a separate label. */
export function positionBadges(p: PlayerRole): HTMLElement {
  const label = positionNames(p);
  return el('span', { class: 'nrl-positions', attrs: { title: label, 'aria-label': label, role: 'img' } },
    ...fullPositions(p).map((role, i) => {
      const learned = role === 'prop' && !!p.learnedProp;
      return el('span', { class: 'nrl-position', text: (learned ? '↗' : '') + POSITION_SHORT[role],
        attrs: { 'data-position-kind': i === 0 ? 'primary' : learned ? 'learned' : 'extra' } });
    }));
}

export function showCardPositions(card: HTMLElement, p: PlayerRole): void {
  const slot = card.querySelector('.nrl-cardpart-position') ?? card.querySelector('.nrl-pcard-pos');
  if (!slot) return;
  slot.replaceChildren(positionBadges(p));
  const label = card.getAttribute('aria-label');
  if (label) card.setAttribute('aria-label', label + '. Full fit at ' + positionNames(p));
}
