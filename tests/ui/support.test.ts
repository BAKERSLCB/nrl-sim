import { afterEach, expect, it, vi } from 'vitest';
import { BRAND } from '../../src/brand';
import { supportPanel } from '../../src/ui/support';
import { stubDocument, type StubNode } from './stubDom';

afterEach(() => vi.unstubAllGlobals());

it('previews only optional version details and never mistakes a draft for delivery', () => {
  stubDocument();
  vi.stubGlobal('navigator', { onLine: false });
  const panel = supportPanel() as unknown as StubNode;
  expect(panel.textContent).toContain('Help & Support');
  expect(panel.querySelector('[data-support-link]')!.attrs.href).toBe('https://straightcooked.com/support');
  const opt = panel.querySelector('[data-support-include]')!;
  const draft = panel.querySelector('[data-support-draft]')!;
  const body = () => new URL(draft.attrs.href!).searchParams.get('body')!;
  expect(new URL(draft.attrs.href!).pathname).toBe('support@straightcooked.com');
  expect(new URL(draft.attrs.href!).searchParams.get('subject')).toBe(BRAND.name + ' help');
  expect(opt.checked).toBe(false);
  const plain = body();
  expect(plain).not.toMatch(/Build|device|token|save|@/i);
  opt.checked = true;
  opt.change();
  expect(body()).toBe(plain + '\r\n' + panel.querySelector('[data-support-preview]')!.textContent);
  opt.checked = false;
  opt.change();
  expect(body()).toBe(plain);
  draft.click();
  expect(panel.textContent).toContain('Offline');
});
