// src/core/storage/native.ts — where the iOS app's native storage meets the game
// (docs/specs/ios.md Phase 2): the save mirror at boot, and how an exported file
// leaves either app. The website keeps the browser's own behaviour, and the Capacitor
// plugins (capacitorFiles.ts) are only ever loaded by a dynamic import in an app. Each
// import sits behind IOS_CODE or SHARE_CODE (platform.ts), so the web build drops them.

import { browserStorage, browserStorageKeys, setMirroredStorage } from './local';
import { startNativeMirror, type MirrorBoot, type MirrorStart } from './nativeMirror';
import { beginNativeCheckpointBoot } from './nativeCheckpoint';
import { IOS_CODE, SHARE_CODE, isIosNative } from './platform';

const noIosCode = (): Promise<never> => Promise.reject(new Error('not in this build'));

function browserMirrorBoot(): MirrorBoot {
  const ios = isIosNative();
  if (ios) setMirroredStorage(null); // read the raw store when reinstalling
  return {
    ios, storage: browserStorage(), keys: browserStorageKeys,
    loadFiles: () => IOS_CODE ? import('./capacitorFiles').then((m) => m.capacitorFiles()) : noIosCode(),
    install: setMirroredStorage,
  };
}

let previousBoot: ReturnType<typeof startNativeMirror> | undefined;

/**
 * main.ts awaits this before anything reads a save, and only in the iOS app.
 * A repeated boot immediately invalidates old outcome confirmations and syncs
 * after the previous writer drains. Production boots once: this is not a hot-swap
 * protocol for callers that keep writing through an old storage reference.
 */
export async function bootNativeMirror(boot = browserMirrorBoot()): Promise<MirrorStart> {
  const attach = beginNativeCheckpointBoot(boot.ios);
  if (!boot.ios) return 'inactive';
  const previous = previousBoot;
  previousBoot = (async () => {
    const prior = await previous;
    await prior?.mirror?.idle();
    return startNativeMirror({...boot, install: (storage, mirror) => {
      if (!attach(storage, mirror)) return false;
      return boot.install(storage, mirror);
    }});
  })();
  return (await previousBoot).start;
}

/** How a file the player exports leaves the game. */
export type ExportPath = 'share-sheet' | 'browser-download';

/** An app's web view cannot follow an `<a download>` (Android drops it without a word), so it shares; the web downloads. */
export function exportPath(app: boolean = SHARE_CODE): ExportPath {
  return app ? 'share-sheet' : 'browser-download';
}

/** A browser download of `text` as `name` (a Blob behind an `<a download>`). */
export function browserDownload(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface DeliverDeps {
  path: ExportPath;
  download: (name: string, text: string) => void;
  /** True when shared, false when the player cancelled; rejects when the sheet failed. */
  share: (name: string, text: string) => Promise<boolean>;
}

const pageDeliver = (): DeliverDeps => ({
  path: exportPath(),
  download: browserDownload,
  share: (name, text) => SHARE_CODE ? import('./capacitorFiles').then((m) => m.shareTextFile(name, text)) : noIosCode(),
});

export interface DeliverOutcome {
  /** The file went out: at once for a download, once the share sheet completes in an app. */
  onDelivered?: () => void;
  /** The share sheet could not open. A cancel calls neither. */
  onShareFailed: () => void;
}

/**
 * Hand the player `text` as a file called `name`: a browser download (synchronous,
 * as before), or in an app the share sheet (Files, Drive, AirDrop…).
 */
export function deliverFile(name: string, text: string, outcome: DeliverOutcome, deps: DeliverDeps = pageDeliver()): void {
  if (deps.path === 'browser-download') {
    deps.download(name, text);
    outcome.onDelivered?.();
    return;
  }
  deps.share(name, text).then(
    (shared) => { if (shared) outcome.onDelivered?.(); },
    (err: unknown) => {
      console.warn('nrl-sim: share sheet failed', err);
      outcome.onShareFailed();
    },
  );
}
