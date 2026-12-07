// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { renderVoiceShortcut } from '../../js/shared/voiceShortcut.js';

const mine = { code: 'ABC123', token: 'secret-token' };

describe('renderVoiceShortcut', () => {
  it('copies the room code and token', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const el = document.createElement('div');
    renderVoiceShortcut(el, mine, '');
    el.querySelector('[data-copy="code"]').click();
    el.querySelector('[data-copy="token"]').click();
    expect(writeText).toHaveBeenNthCalledWith(1, 'ABC123');
    expect(writeText).toHaveBeenNthCalledWith(2, 'secret-token');
    await Promise.resolve();
    await Promise.resolve();
    expect(el.querySelector('[data-copy="token"]').textContent).toBe('복사됨');
  });

  it('never prints the token on the page', () => {
    const el = document.createElement('div');
    renderVoiceShortcut(el, mine, '');
    expect(el.textContent).not.toContain('secret-token');
  });

  it('shows the shortcut link only when one is set', () => {
    const el = document.createElement('div');
    renderVoiceShortcut(el, mine, '');
    expect(el.querySelector('.shortcut-get')).toBeNull();
    renderVoiceShortcut(el, mine, 'https://www.icloud.com/shortcuts/x');
    expect(el.querySelector('.shortcut-get').href).toBe('https://www.icloud.com/shortcuts/x');
    expect(el.querySelector('.shortcut-guide').getAttribute('href')).toBe('shortcut');
  });
});
