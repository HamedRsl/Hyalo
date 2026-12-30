import { mockMobileViewport } from '../../../src/testing/mobile-viewport';
import { focusedMobileEditor, trackMobileViewport } from './mobile-viewport';

describe('trackMobileViewport', () => {
  it('does not count the desktop horizontal scrollbar as a software keyboard', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const height = vi
      .spyOn(document.documentElement, 'clientHeight', 'get')
      .mockReturnValue(window.innerHeight - 17);
    const target = document.body.appendChild(document.createElement('div'));
    const input = target.appendChild(document.createElement('input'));
    const changed = vi.fn();
    const stop = trackMobileViewport(target, changed);
    try {
      viewport.height = height();
      input.focus();
      await nextFrame();
      expect(changed).not.toHaveBeenCalled();
      expect(target.style.getPropertyValue('--_hy-keyboard-overlap')).toBe('');
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(changed).toHaveBeenCalledExactlyOnceWith(220);
    } finally {
      stop();
      height.mockRestore();
      target.remove();
      restore();
    }
  });

  it('keeps the reduced height when the visual viewport pans to the bottom edge', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const target = document.body.appendChild(document.createElement('div'));
    const input = target.appendChild(document.createElement('input'));
    const changed = vi.fn();
    const stop = trackMobileViewport(target, changed);
    try {
      input.focus();
      viewport.height -= 260;
      viewport.offsetTop = 260;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(changed).toHaveBeenLastCalledWith(0);
      expect(target.style.getPropertyValue('--_hy-keyboard-overlap')).toBe('0px');
      expect(target.style.getPropertyValue('--_hy-keyboard-viewport')).toBe(viewport.height + 'px');

      viewport.offsetTop -= 40;
      viewport.dispatchEvent(new Event('scroll'));
      await nextFrame();
      expect(changed).toHaveBeenLastCalledWith(40);
      expect(target.style.getPropertyValue('--_hy-keyboard-overlap')).toBe('40px');

      viewport.height += 260;
      viewport.offsetTop = 0;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(changed).toHaveBeenLastCalledWith(0);
      expect(target.style.getPropertyValue('--_hy-keyboard-viewport')).toBe('');
    } finally {
      stop();
      target.remove();
      restore();
    }
  });

  it('ignores a short height gain while the keyboard stays open', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const target = document.body.appendChild(document.createElement('div'));
    const input = target.appendChild(document.createElement('input'));
    const changed = vi.fn();
    const stop = trackMobileViewport(target, changed);
    const resize = async (delta: number) => {
      viewport.height += delta;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
    };
    try {
      input.focus();
      await resize(-300);
      await resize(64);
      await resize(-64);
      await new Promise((resolve) => setTimeout(resolve, 250));
      await nextFrame();
      expect(changed.mock.calls).toEqual([[300]]);

      await resize(64);
      expect(changed).toHaveBeenCalledTimes(1);
      await vi.waitFor(() => expect(changed.mock.calls).toEqual([[300], [236]]));
    } finally {
      stop();
      target.remove();
      restore();
    }
  });

  it('updates when focus moves within nested open shadow roots', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const target = document.body.appendChild(document.createElement('div'));
    const outer = target.appendChild(document.createElement('div'));
    const outerRoot = outer.attachShadow({ mode: 'open' });
    const nested = outerRoot.appendChild(document.createElement('div'));
    const root = nested.attachShadow({ mode: 'open' });
    const input = root.appendChild(document.createElement('input'));
    const second = root.appendChild(document.createElement('textarea'));
    const button = root.appendChild(document.createElement('button'));
    const change = vi.fn();
    const stop = trackMobileViewport(target, change);
    const overlap = () => target.style.getPropertyValue('--_hy-keyboard-overlap');
    try {
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      input.focus();
      await nextFrame();
      expect(document.activeElement).toBe(outer);
      expect(focusedMobileEditor(target)).toBe(input);
      expect(focusedMobileEditor(document.createElement('div'))).toBeNull();
      expect(overlap()).toBe('220px');

      second.focus();
      await nextFrame();
      expect(change.mock.calls).toEqual([[220], [220]]);

      button.focus();
      await nextFrame();
      expect(overlap()).toBe('');
      expect(change.mock.calls).toEqual([[220], [220], [0]]);

      stop();
      input.focus();
      await nextFrame();
      expect(change).toHaveBeenCalledTimes(3);
    } finally {
      stop();
      target.remove();
      restore();
    }
  });
  it('uses the visual bottom edge only for a focused editor and stops when cleaned up', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const target = document.createElement('div');
    const input = target.appendChild(document.createElement('input'));
    document.body.appendChild(target);
    const change = vi.fn();
    const stop = trackMobileViewport(target, change);
    const overlap = () => target.style.getPropertyValue('--_hy-keyboard-overlap');
    try {
      viewport.height -= 260;
      viewport.offsetTop = 40;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(change).not.toHaveBeenCalled();

      input.focus();
      await nextFrame();
      expect(overlap()).toBe('220px');
      expect(document.activeElement).toBe(input);
      expect(target.style.getPropertyValue('--_hy-keyboard-viewport')).toBe(viewport.height + 'px');

      viewport.scale = 1.4;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(overlap()).toBe('');

      viewport.scale = 1;
      viewport.dispatchEvent(new Event('scroll'));
      await nextFrame();
      expect(overlap()).toBe('220px');
      input.blur();
      await nextFrame();
      expect(overlap()).toBe('');

      input.focus();
      stop();
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(change.mock.calls).toEqual([[220], [0], [220], [0]]);
      expect(overlap()).toBe('');
    } finally {
      stop();
      target.remove();
      restore();
    }
  });
});
