import { WEB_ACCOUNTS, webAccount, webCheckout, type AccountAction, type Intent } from '../../commercial/webAccount';
import { button, closeModal, el } from '../dom';

type Club = { name: string; later(): void; replay(): void };

function action(label: string, id: string, run: () => void, primary = false) {
  const b = button(label, run, primary ? {class:'nrl-btn-primary'} : {});
  b.setAttribute('data-nrl-' + id, '');
  return b;
}

export function webPanel(offer: boolean, club?: Club): HTMLElement {
  const root = el('div', {class:'nrl-paywall', attrs:offer
    ? {'data-nrl-paywall':'', 'data-storefront':'web'} : {'data-nrl-login-panel':''}});
  const title = (text: string) => el('h2', {text});
  const note = (text: string) => el('p', {class:'nrl-paywall-note', text});
  const row = (...children: HTMLElement[]) => el('div', {class:'nrl-paywall-foot'}, ...children);
  const message = el('p', {class:'nrl-paywall-status', attrs:{role:'status'}});
  let busy = false;
  let view = 0;
  let deletionFlow: string | undefined;
  const back = () => action('‹ Back', 'login-back', () => {
    if (busy) return;
    if (offer || webAccount.current()) home();
    else closeModal();
  });

  async function submit(input: AccountAction, intent: Intent) {
    if (busy) return;
    busy = true;
    const before = view;
    message.textContent = 'Checking…';
    const result = await webAccount.run(input);
    busy = false;
    if (before !== view || !root.isConnected) return;
    message.textContent = '';
    switch (result.state) {
      case 'signed': case 'guest': return home();
      case 'code': return form(intent, result.flow);
      case 'requested':
        view++;
        root.replaceChildren(title('Deletion requested'), note('Access is locked while your request is reviewed. Local saves stay on this device.'), back());
        return;
      case 'switch': return submit({action:'status'}, intent);
      case 'limited': message.textContent = 'Too many tries. Wait a minute and try again.'; break;
      case 'expired': form(intent); message.textContent = 'Code expired. Request a fresh one.'; break;
      case 'invalid': message.textContent = input.action === 'send' ? 'Check the email address.' : 'Invalid or expired code. Check it or request a new one.'; break;
      case 'unavailable':
        home();
        message.textContent = webAccount.pendingLogout()
          ? webAccount.logoutSaved() ? 'Locked here. Reconnect to finish signing out before switching accounts.'
            : 'Sign-out could not be saved. Stay on this page and reconnect before leaving this device.'
          : 'Couldn’t check your account. Check your connection and try again. Your local club stays here.';
    }
  }

  function form(intent: Intent, flow?: string) {
    const verify = !!flow;
    deletionFlow = intent === 'delete' ? flow : undefined;
    view++;
    message.textContent = '';
    const removing = intent === 'delete';
    const input = el('input', {class:'nrl-title-input', attrs:verify
      ? {type:'text', inputmode:'numeric', autocomplete:'one-time-code', maxlength:'6', placeholder:'6-digit code', 'aria-label':'Email code', 'data-nrl-otp':''}
      : {type:'email', autocomplete:'email', maxlength:'254', placeholder:'Email address', 'aria-label':'Email address', 'data-nrl-email':''}});
    const go = () => {
      if (verify && !/^\d{6}$/.test(input.value)) { message.textContent = 'Enter all six digits.'; return; }
      if (!verify && !removing && (!input.value.trim() || !input.validity.valid)) { message.textContent = 'Enter your email address.'; return; }
      void submit(verify ? {action:'verify', intent, flow, code:input.value} : {action:'send', intent, email:input.value}, intent);
    };
    input.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Enter') { event.preventDefault(); go(); }
    });
    const text = removing ? 'This locks all web sessions and requests account deletion. Paid access may be lost. Export any saves first. Local clubs stay on this device.'
      : intent === 'unlock' ? 'We’ll create a web account if needed. No payment today. Your club stays on this browser.'
      : 'Use the email you bought with. No new account will be created.';
    const controls = row(action(verify ? (removing ? 'Confirm deletion request' : 'Verify code') : 'Send code',
      verify ? 'verify' : 'send-code', go, true), back());
    if (verify) controls.append(action('New code', 'new-code', () => { if (!busy) form(intent); }));
    const help = note('Lost access? Contact support@straightcooked.com. Never share your code.');
    root.replaceChildren(title(removing ? 'Request account deletion' : verify ? 'Check your email' : 'Sign in on web'),
      note(verify ? 'If eligible, a code is on its way. It expires in 10 minutes.' : text),
      ...(!verify && removing ? [] : [input]), controls, message, help);
    if (input.isConnected) input.focus();
  }

  function home() {
    deletionFlow = undefined;
    view++;
    message.textContent = '';
    const member = webAccount.current();
    const controls = row();
    if (club) controls.append(action('Not now', 'paywall-later', club.later), action('Replay the finals', 'paywall-replay', club.replay));
    if (!WEB_ACCOUNTS) {
      root.replaceChildren(title('Web unlock unavailable'), note('Your local career is safe. Please try again later.'), controls);
    } else if (webAccount.pendingLogout()) {
      root.replaceChildren(title('Account locked'), action('Finish signing out','logout', () => void submit({action:'logout'},'return')), message, controls);
    } else if (webAccount.needsCheck()) {
      root.replaceChildren(title('Account unavailable'), note('Reconnect to check your web access. Your local club stays here.'),
        row(action('Retry', 'account-retry', () => void submit({action:'status'}, 'return')),
          action('Sign out', 'logout', () => void submit({action:'logout'}, 'return'))), message, controls);
    } else if (member) {
      root.replaceChildren(title(member.owned ? 'Web purchase verified' : 'Signed in on web'),
        note(member.hint), note(member.owned ? 'Web access is active. Saves are still local to this browser.'
          : 'No web purchase found. Try the email you bought with. Checkout is not open yet.'),
        row(action('Sign out / switch', 'logout', () => void submit({action:'logout'},'return')),
          action('Delete account', 'delete-account', () => form('delete'))), message, controls);
    } else if (!offer) form('return');
    else {
      root.replaceChildren(title(club ? club.name : 'Full career on web'),
        note('A$9.99 once in Australia · Web only. ' + (webCheckout.available ? '' : 'Checkout is not open yet.')),
        row(action('Unlock on web', 'web-unlock', () => form('unlock'), true),
          action('Already paid? Sign in', 'paywall-login', () => form('return'))), message, controls);
    }
  }
  home();
  // Remove stale identity text immediately on logout from another tab.
  const stop = webAccount.watch(() => {
    if (busy || !root.isConnected) return;
    // On return from the mail app, retain only the original deletion form.
    // It contains no account information while the session is rechecked.
    if (deletionFlow && (webAccount.needsCheck() || webAccount.current()?.flow === deletionFlow)) return;
    if (deletionFlow || root.querySelector('[data-nrl-logout]') || webAccount.current()) home();
  });
  const observer = new MutationObserver(() => {
    if (!root.isConnected) { stop(); observer.disconnect(); }
  });
  observer.observe(document.body, {childList:true, subtree:true});
  return root;
}
