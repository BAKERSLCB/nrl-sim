import { afterEach, expect, it } from 'vitest';
import { bus } from '../../src/core/events';
import { createNewGame, getState, loadState, setState } from '../../src/core/state';
import { initNewsInbox, NewsInbox } from '../../src/ui/inbox';

afterEach(() => bus.clear());

it('keeps session news across ordinary changes but clears it even for an identical replacement', () => {
  const original = createNewGame('Local', 91);
  const inbox = new NewsInbox();
  const off = initNewsInbox(inbox);
  bus.emit('ui:notify', { text: 'Private message', kind: 'info' });
  setState({ week: 2 });
  expect(inbox.items().map(n => n.text)).toEqual(['Private message']);
  expect(inbox.unreadCount).toBe(1);
  const saved = structuredClone(getState());
  loadState(saved);
  expect(inbox.items()).toEqual([]);
  expect(inbox.unreadCount).toBe(0);
  expect(getState().eventDeck.pending).toEqual(original.eventDeck.pending);
  expect(JSON.stringify(saved)).not.toContain('Private message');
  off();
  bus.emit('ui:notify', { text: 'Ignored', kind: 'info' });
  expect(inbox.size).toBe(0);
});

it('retains a new club notice sent during the replacement without showing the previous club', () => {
  const first = createNewGame('First', 1);
  const inbox = new NewsInbox();
  const stop = bus.on('state:changed', () => bus.emit('ui:notify', { text: 'New club', kind: 'success' }));
  const off = initNewsInbox(inbox);
  bus.emit('ui:notify', { text: 'Old club', kind: 'info' });
  loadState({ ...first, clubName: 'Second' });
  expect(inbox.items().map(n => n.text)).toEqual(['New club']);
  expect(inbox.unreadCount).toBe(1);
  off();
  stop();
  loadState(first);
  expect(inbox.size).toBe(1);
});
