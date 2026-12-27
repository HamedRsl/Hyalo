import { EXAMPLES } from './examples/motion';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HyButton } from '@hyalo/angular/button';
import { HY_CARD } from '@hyalo/angular/card';
import { HyMagnetic, HyReveal, HyTilt } from '@hyalo/angular/interaction';
import { HyFidelity } from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsExample } from '../shared/example';
import { DocsPage } from '../shared/page';

@Component({
  selector: 'docs-motion',
  imports: [
    DocsPage,
    DocsExample,
    DocsApiTable,
    RouterLink,
    HY_CARD,
    HyButton,
    HyTilt,
    HyMagnetic,
    HyReveal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './motion.html',
})
export default class MotionPage {
  protected readonly examples = EXAMPLES;

  protected readonly fidelity = inject(HyFidelity);
  protected readonly motion = inject(HyMotion);

  protected readonly rows: ApiRow[] = [
    {
      name: 'hyTilt',
      type: 'directive',
      description: 'Tilts toward the cursor and moves a glow. Inputs: tiltMax, tiltGlow.',
    },
    {
      name: 'hyMagnetic',
      type: 'directive',
      description: 'Pulls toward the cursor. Inputs: magneticStrength, magneticMax.',
    },
    {
      name: 'hyReveal',
      type: 'directive',
      description: 'Reveals on scroll. Inputs: revealDelay, revealFrom, revealRepeat.',
    },
    {
      name: 'hyRipple',
      type: 'directive',
      description: 'An optional light ripple from the press point. Input: rippleDisabled.',
    },
    {
      name: 'hyInteractive',
      type: 'directive',
      description: 'Writes data-hover, data-press and data-focus-visible for CSS.',
    },
    {
      name: 'HyMotion',
      type: 'service',
      description: 'reduced(), enabled(), setReduced(), gsap().',
    },
    { name: 'HyFidelity', type: 'service', description: 'tier() and setTier().' },
  ];
}
