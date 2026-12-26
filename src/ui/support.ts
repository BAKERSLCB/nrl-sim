// #1958. Local help remains readable offline. Only the player's mail app can send a report.
import { BRAND } from '../brand';
import { APP_VERSION } from '../content/releases';
import { APP_PLATFORM } from '../platform';
import { buildLabel } from './buildInfo';
import { el } from './dom';

const ADDRESS = 'support@straightcooked.com';
const HELP = 'https://straightcooked.com/support';
const SUBJECT = BRAND.name + ' help';
const QUESTIONS = 'What happened?\r\n\r\nWhat did you tap just before it happened?\r\n\r\nWhat did you expect?\r\n';

export function supportPanel(): HTMLElement {
  const info = 'Game ' + APP_VERSION + ' · ' + APP_PLATFORM + ' · Build ' + buildLabel();
  const include = el('input', { attrs: { type: 'checkbox', 'data-support-include': '' } });
  const status = el('p', { attrs: { role: 'status' } });
  const draft = el('a', { text: 'Report a bug by email', attrs: { 'data-support-draft': '' }, onClick: () => {
    status.textContent = typeof navigator !== 'undefined' && navigator.onLine === false
      ? 'Offline. Keep your draft and send it when you’re connected.'
      : 'Check your mail app and press Send there. If it didn’t open, email the address below.';
  } });
  const refresh = () => {
    const body = QUESTIONS + (include.checked ? '\r\n' + info : '');
    draft.setAttribute('href', 'mailto:' + ADDRESS + '?subject=' + encodeURIComponent(SUBJECT) + '&body=' + encodeURIComponent(body));
  };
  include.addEventListener('change', refresh);
  refresh();
  return el('details', { class: 'nrl-help' },
    el('summary', { text: 'Help & Support' }),
    el('p', {}, el('b', { text: 'Missing career? ' }),
      'Try Continue on the same device and browser. Keep the app and its data. Don’t start over in that slot.'),
    el('p', {}, el('b', { text: 'Offline? ' }),
      'Use the saved club on this device. Don’t assume there’s a cloud copy. If saving fails, keep the game open and free up space elsewhere.'),
    el('p', {}, el('b', { text: 'Already paid? ' }),
      'Try Restore purchases in the offer with the same store account. This checks access only. Still locked? Contact us before buying again.'),
    el('p', {}, el('b', { text: 'Settings ' }), 'Open the gear in your club for sound and text size.'),
    el('a', { text: 'Straight Cooked support', attrs: {
      href: HELP, target: '_blank', rel: 'noopener noreferrer', 'data-support-link': '',
    } }),
    el('p', { text: 'In your email, tell us what went wrong and how to repeat it. You can add a cropped screenshot. Leave out personal details, passwords, receipts and saves.' }),
    el('label', {}, include, ' Include these game details in the draft'),
    el('p', { text: info, attrs: { 'data-support-preview': '' } }),
    draft, status,
    el('p', { text: 'Nothing sends automatically. If email fails, try ' + ADDRESS + ' when online. Keep the email thread for follow-up.' }));
}
