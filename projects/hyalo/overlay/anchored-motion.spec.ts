import { hyConnectedPositions, hyDropdownPositions, ɵsetAnchoredMotion } from './positions';
import { HyPresence } from './presence';

describe('anchored overlay motion', () => {
  it.each(['ltr', 'rtl'] as const)(
    'uses the actual dropdown edge and writing direction (%s)',
    (direction) => {
      const panel = document.createElement('div');
      const [below, above] = hyDropdownPositions();
      const inline = direction === 'rtl' ? 'right' : 'left';
      ɵsetAnchoredMotion(panel, below!, direction);
      expect(panel.style.transformOrigin).toBe(`${inline} top`);
      expect(panel.dataset['hyAnchorEdge']).toBe('top');
      ɵsetAnchoredMotion(panel, above!, direction);
      expect(panel.style.transformOrigin).toBe(`${inline} bottom`);
      expect(panel.dataset['hyAnchorEdge']).toBe('bottom');
    },
  );

  it.each(['ltr', 'rtl'] as const)(
    'anchors opposite horizontal popover placement (%s)',
    (direction) => {
      const panel = document.createElement('div');
      const [end, fallback] = hyConnectedPositions('end');
      const first = direction === 'rtl' ? 'right' : 'left';
      const last = direction === 'rtl' ? 'left' : 'right';
      ɵsetAnchoredMotion(panel, end!, direction);
      expect(panel.dataset['hyAnchorEdge']).toBe(first);
      expect(panel.style.transformOrigin).toBe(`${first} center`);
      ɵsetAnchoredMotion(panel, fallback!, direction);
      expect(panel.dataset['hyAnchorEdge']).toBe(last);
      expect(panel.style.transformOrigin).toBe(`${last} center`);
    },
  );

  it('cancels the stale exit timer when a panel is detached or reopens on another side', () => {
    vi.useFakeTimers();
    try {
      const panel = document.createElement('div');
      const presence = new HyPresence();
      const done = vi.fn();
      const [below, above] = hyDropdownPositions();
      ɵsetAnchoredMotion(panel, below!, 'ltr');
      presence.enter(panel);
      presence.leave(panel, done);
      ɵsetAnchoredMotion(panel, above!, 'rtl');
      presence.enter(panel);
      vi.runAllTimers();
      expect(done).not.toHaveBeenCalled();
      expect(panel.dataset['state']).toBe('open');
      expect(panel.dataset['hyAnchorEdge']).toBe('bottom');
      presence.leave(panel, done);
      presence.cancelExit();
      vi.runAllTimers();
      expect(done).not.toHaveBeenCalled();
      expect(presence.leaving).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
