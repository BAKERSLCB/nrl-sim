// Private web play is an ordinary League career. Changing careerNamespace()
// would make it a playtest and bypass the demo gate. Instead bind only the
// storage view and writer target, once per document, until a full reload.
import type { StorageLike } from './local';

let playing: { prefix: string; storage: StorageLike } | undefined;

export function bindPlayingStorage(prefix: string, storage: StorageLike): void {
  if (!import.meta.env.DEV || playing) throw new Error('Cannot change career storage');
  playing = { prefix, storage };
}

export function playingStorage() {
  return import.meta.env.DEV ? playing : undefined;
}
