// Opt-in loopback title only. Select an account slot before entering play.
import { bytes, MAX_REQUEST_BYTES, OversizedSave } from './limits';
import { openPrivateCareer, type OpenMode, type PrivateCareer } from './play';
import { slotWriterLocksSupported } from '../core/storage/writerSession';
import { webAccount } from '../commercial/webAccount';
import type { SlotInspection } from '../core/save';
import { browserStorage, LocalSaveStore, prefixedStorage } from '../core/storage/local';
import type { SaveMeta } from '../core/storage/types';
import { webOwnerPrefix } from '../core/storageKeys';
import { button, closeModal, el, openModal } from '../ui/dom';
import { WebRemote } from './remote';
import { WebCareerSync, type SyncState } from './sync';
import { syncMessage, watchTitle } from './title';

function action(text: string, key: string, click: () => void) {
  const control = button(text, click);
  control.setAttribute('data-save-action', key);
  return control;
}
const note = (text: string) => el('p', { text });
const label = (m: SaveMeta) => `${m.club} · Season ${m.season}, week ${m.week}`;

async function request(args: Record<string, unknown>, current: () => boolean): Promise<unknown> {
  const body = JSON.stringify(args);
  if (args.p_op === 'write' && bytes(body) > MAX_REQUEST_BYTES) throw new OversizedSave();
  const response = await fetch('/api/web-saves', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Coach-Request': '1' },
    credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    body, signal: AbortSignal.timeout(14000),
  });
  if ((response.status === 401 || response.status === 403) && current()) webAccount.invalidate(true);
  if (response.status === 413 && args.p_op === 'write') throw new OversizedSave();
  if (!response.ok) throw new Error('Could not check cloud storage');
  return response.json();
}

// The account service issues a new member object on each verified session
// check. Pin its partition across panel closes and retries, even if two
// accounts have the same masked address. Never persist a login binding.
const partitions = new WeakMap<object, string>();

export function openWebSaves(guest: SlotInspection, titleCurrent: () => boolean, enter: (slot: number, career: PrivateCareer) => void): void {
  const panel = el('div', { attrs: { 'data-web-saves': '' } });
  const status = el('p', { attrs: { role: 'status' } });
  const content = el('div');
  panel.append(el('h2', { text: 'Cloud saves' }), status, content, el('style', { text: `
    [data-web-saves] { width: min(420px, 76vw); overflow-wrap: anywhere; line-height: 1.35; }
    [data-web-saves] p { margin: 4px 0; color: var(--nrl-muted); }
    [data-web-saves] [role=status] { margin: 8px 0 12px; color: var(--nrl-text); }
    [data-web-saves] [data-sync-state=conflict] p { color: var(--nrl-text); }
    [data-web-saves] section { padding: 10px 12px; background: var(--nrl-raised); border-radius: 10px; margin-bottom: 8px; }
    [data-web-saves] [data-sync-state=synced] p { color: var(--nrl-accent); }
    [data-web-saves] .nrl-btn { margin: 4px 6px 0 0; }
  ` }));
  const stopWatching = webAccount.watch(() => { void connect(); });
  let stopSync: (() => void) | undefined;
  let generation = 0;
  function reset() {
    generation++;
    stopSync?.();
    stopSync = undefined;
    content.replaceChildren();
  }
  openModal(panel, { closeButton: true, onRemove: () => { stopWatching(); reset(); } });

  async function connect() {
    reset();
    const turn = generation;
    const account = webAccount.current();
    const current = () => turn === generation && panel.isConnected && titleCurrent() &&
      webAccount.current() === account && !webAccount.pendingLogout();
    if (!navigator.onLine || webAccount.needsCheck() || !account?.owned || webAccount.pendingLogout()) {
      status.textContent = !navigator.onLine ? 'Offline. Private saves are hidden until you reconnect.'
        : webAccount.needsCheck() ? 'Couldn’t check your account. Reconnect and retry.'
        : 'Sign in with a verified web purchase to use cloud saves. Guest careers stay here.';
      content.append(action('Back to Careers', 'back', closeModal));
      if (navigator.onLine && webAccount.needsCheck())
        content.append(action('Retry', 'retry', () => { void webAccount.run({ action: 'status' }); }));
      return;
    }
    if (!slotWriterLocksSupported()) {
      status.textContent = 'This browser cannot lock private careers. Try another browser.';
      return;
    }
    const storage = browserStorage();
    if (!storage) { status.textContent = 'Browser storage is unavailable. No saves changed.'; return; }
    status.textContent = syncMessage.checking;
    let binding: unknown;
    try { binding = await request({ p_op: 'scope' }, current); } catch { /* fail closed */ }
    if (!current()) return;
    if (!binding || typeof binding !== 'object' || !('scope' in binding) || !('hint' in binding) ||
      typeof binding.scope !== 'string' || !/^[a-f0-9]{32}$/.test(binding.scope)) {
      status.textContent = 'Private saves unavailable. Check your account and retry.';
      content.append(action('Retry', 'retry', () => { void webAccount.run({ action: 'status' }); }));
      return;
    }
    const pinned = partitions.get(account);
    if (binding.hint !== account.hint || (pinned !== undefined && binding.scope !== pinned)) {
      webAccount.invalidate(true);
      return;
    }
    const owner = binding.scope;
    const hint = binding.hint;
    partitions.set(account, owner);
    const remote = new WebRemote({ owner, current, rpc: async (_, args) => ({
      data: await request(args, current), error: null,
    }) });
    const sync = new WebCareerSync(storage, remote);
    const local = new LocalSaveStore(prefixedStorage(storage, webOwnerPrefix(owner)), guest.summaries.length);
    const refresh = () => { if (current()) void connect(); };
    const retry = () => action('Check again', 'retry', refresh);

    function pause(text: string) {
      stopSync?.();
      stopSync = undefined;
      status.textContent = text;
      content.replaceChildren();
    }

    async function perform(work: () => Promise<SyncState>) {
      if (!current()) return;
      pause('Saving…');
      const result = await work().catch(() => ({ kind: 'failed' } as const));
      if (!current()) return;
      if (result.kind === 'queued' || result.kind === 'synced') { refresh(); return; }
      status.textContent = syncMessage[result.kind];
      content.append(retry());
    }

    function confirm(text: string, buttonText: string, work: () => Promise<SyncState>) {
      if (!current()) return;
      pause(text);
      content.append(action(buttonText, 'confirm', () => { void perform(work); }), action('Cancel', 'cancel', refresh));
    }

    async function backup(slot: number, free: number) {
      if (!current()) return;
      pause('Checking the previous cloud save…');
      try {
        const copy = await remote.snapshot(slot, true);
        if (!current()) return;
        if (copy) return confirm(`Copy ${label(copy.meta)} into empty slot ${free}? Your current career stays in slot ${slot}.`,
          'Restore a copy', () => sync.restoreBackup(slot, free, copy.meta.checksum));
        status.textContent = 'No previous cloud save for this slot.';
      } catch {
        if (!current()) return;
        status.textContent = 'Couldn’t verify the backup. Nothing was restored.';
      }
      content.append(retry());
    }

    async function resume(slot: number, meta: SaveMeta, mode: OpenMode) {
      if (!current() || !storage) return;
      pause('Checking your career…');
      const result = await openPrivateCareer(storage, remote, slot, meta, mode, request, current);
      if (typeof result !== 'string') {
        closeModal();
        enter(slot, result);
      } else if (current()) {
        status.textContent = result;
        content.append(retry());
      }
    }

    function show(states: SyncState[] | 'checking') {
      if (!current()) return;
      content.replaceChildren();
      if (states === 'checking') { status.textContent = syncMessage.checking; return; }
      status.textContent = `${hint} · Choose an account career. Guest careers stay on this browser.`;
      const free = states.findIndex(s => s.kind === 'empty') + 1;
      let slots;
      try { slots = local.list(); }
      catch { status.textContent = 'Couldn’t read this browser’s saves.'; content.append(retry()); return; }
      for (const { slot, meta } of slots) {
        const state = states[slot - 1];
        const section = el('section', { attrs: { 'data-save-slot': String(slot), 'data-sync-state': state.kind } });
        section.append(el('strong', { text: `Slot ${slot}${meta ? ' · ' + label(meta) : ''}` }), note(syncMessage[state.kind]));
        const mode = state.kind;
        if (meta && (mode === 'synced' || mode === 'parked-match' || mode === 'too-large')) {
          const label = mode === 'synced' ? 'Continue ▸' : mode === 'too-large' ? 'Continue here ▸' : 'Resume match ▸';
          section.append(action(label, 'continue', () => { void resume(slot, meta, mode); }));
        }
        const source = guest.listings.find(row => row.slot === slot)?.meta;
        const summary = guest.summaries.find(row => row.slot === slot);
        if (state.kind === 'empty' && source && summary?.status === 'ok' && !summary.classic) {
          section.append(action(`Copy ${source.club}…`, 'attach', () => confirm(
            `Copy ${label(source)} to ${hint} in slot ${slot}? Your original stays on this browser. Only this career will be uploaded.`,
            'Copy to my account', () => sync.attach(slot, { owner, checksum: source.checksum, confirmed: true }))));
        } else if (state.kind === 'conflict') {
          if (state.recovery) {
            section.append(note(`This browser only · ${label(state.device)}`),
              note(`Other devices can Continue · ${label(state.cloud)}`),
              note(state.recovery === 'oversize'
                ? 'This save is too large to upload. Keep this browser’s data. Playing here leaves the cloud copy unchanged.'
                : 'Playing here still saves to this browser only. Keep its data.'),
              action('Play local copy only ▸', 'continue', () => { void resume(slot, state.device, state); }));
          } else section.append(note(`This device · ${label(state.device)}`), note(`Cloud · ${label(state.cloud)}`));
          if (free && state.recovery !== 'oversize') section.append(action('Keep both…', 'both', () => confirm(
            `Move the device copy to slot ${free} and keep the cloud copy in slot ${slot}?`,
            'Keep both', () => sync.keepBoth(slot, free, state))));
          else if (!state.recovery) section.append(note('No empty account slot is available. This browser holds one version and the cloud holds the other.'),
            note('Keep this browser’s data. This pilot can’t free account slots. Deleting a guest club won’t help. If space opens, tap Check again here, then Keep both.'));
        } else if (free && (state.kind === 'synced' || state.kind === 'invalid')) {
          section.append(action('Check backup', 'backup', () => { void backup(slot, free); }));
        }
        content.append(section);
      }
      content.append(retry(), action('Back to Careers', 'back', closeModal));
    }

    stopSync = watchTitle(sync, show);
  }
  void connect();
}
