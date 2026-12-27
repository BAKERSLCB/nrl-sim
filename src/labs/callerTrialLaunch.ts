import manifest from '../../scripts/caller-c-lines.json';
import { beginTrial } from './callerTrial';

const listeningSite = 'https://big-coach-caller-c.straightcooked.workers.dev';
const byteCount = manifest.lines.reduce((sum, line) => sum + line.bytes, 0);

// One authenticated transfer in manifest order. Reject the whole pack on version
// skew so a stale listening page can't call the wrong player or ruling.
export async function verifyTrialPack(pack: ArrayBuffer): Promise<Map<string, ArrayBuffer>> {
  if (pack.byteLength !== byteCount || byteCount > 500_000) throw new Error('Wrong pack size');
  const clips = new Map<string, ArrayBuffer>();
  let offset = 0;
  for (const { key, bytes, sha256 } of manifest.lines) {
    const clip = pack.slice(offset, offset + bytes);
    const hash = await crypto.subtle.digest('SHA-256', clip);
    if (Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') !== sha256) {
      throw new Error('Wrong clip');
    }
    clips.set(import.meta.env.BASE_URL + 'audio/caller-c/' + key + '.m4a', clip);
    offset += bytes;
  }
  return clips;
}

export function receiveTrialPack(opener: Window): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
    }
    function receive(event: MessageEvent) {
      if (event.origin !== listeningSite || event.source !== opener || event.data?.type !== 'caller-pack') return;
      cleanup();
      const pack = event.data.pack;
      if (pack instanceof ArrayBuffer) resolve(pack);
      else reject(new Error('Missing audio'));
    }
    const timer = setTimeout(() => { cleanup(); reject(new Error('Trial timed out')); }, 10_000);
    window.addEventListener('message', receive);
    try { opener.postMessage({ type: 'caller-ready' }, listeningSite); }
    catch (error) { cleanup(); reject(error); }
  });
}

export async function launchCallerTrial(): Promise<void> {
  const panel = document.createElement('section');
  panel.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-content:center;text-align:center;padding:20px;background:#061729;overflow:auto';
  const title = document.createElement('h1');
  title.textContent = 'Caller C';
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  message.textContent = 'Checking the match recordings…';
  panel.append(title, message);
  document.body.append(panel);
  let ready = false;
  try {
    if (!window.opener) throw new Error('Open from the listening page');
    const clips = await verifyTrialPack(await receiveTrialPack(window.opener));
    beginTrial(clips);
    ready = true;
    message.textContent = 'Voice on for this tab. Turn sideways and watch a League Career match at 1×. Your usual dev saves apply.';
  } catch {
    message.textContent = 'No recordings loaded. Reopen the private listening link in Safari and try again.';
  }
  const button = document.createElement('button');
  button.style.cssText = 'border:none;border-radius:12px;background:#ffd446;color:#061729;padding:15px;font:bold 17px system-ui';
  button.textContent = ready ? 'Play with Caller C' : 'Continue without Caller C';
  await new Promise<void>(resolve => {
    button.onclick = () => {
      if (ready) {
        try {
          const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
          if (session) session.type = 'playback';
        } catch { /* Keep normal sound on devices without session selection. */ }
      }
      panel.remove();
      resolve();
    };
    panel.append(button);
  });
}
