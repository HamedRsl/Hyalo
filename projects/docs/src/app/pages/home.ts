import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HyButton } from '@hyalo/angular/button';
import { HY_CARD } from '@hyalo/angular/card';
import { HyCodeBlock } from '@hyalo/angular/code-block';
import { HyIcon } from '@hyalo/angular/icon';
import { HyReveal, HyTilt } from '@hyalo/angular/interaction';
import hyaloPackage from '../../../../hyalo/package.json';
import { NAV } from '../nav';
import { DocsPage } from '../shared/page';

const DOCUMENTED_COMPONENTS =
  NAV.find((group) => group.title === 'Components')?.items.filter(
    (item) => item.path !== '/components',
  ).length ?? 0;

@Component({
  selector: 'docs-home',
  imports: [DocsPage, RouterLink, HyButton, HyCodeBlock, HyIcon, HY_CARD, HyTilt, HyReveal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export default class HomePage {
  protected readonly version = hyaloPackage.version;
  protected readonly eyebrow = `Hyalo ${this.version}`;
  protected readonly componentCount = DOCUMENTED_COMPONENTS;
  protected readonly lead = `${this.componentCount} calm, glassy components built on Angular Aria and the CDK. Signals all the way down, zoneless, server-render safe, and usable with a keyboard or a screen reader in both reading directions.`;

  protected readonly ngAddCommand = 'ng add @hyalo/angular';
  protected readonly manualInstallCommand = 'npm install @hyalo/angular @angular/cdk @angular/aria';
  protected readonly stylesConfig =
    '"styles": ["node_modules/@hyalo/angular/styles/hyalo.css", "src/styles.css"]';

  protected readonly nextSteps = [
    {
      path: '/foundations',
      title: 'Foundations',
      body: 'Design tokens, glass materials, palettes, shared inputs and locale messages.',
    },
    {
      path: '/theming',
      title: 'Theming',
      body: 'Override system and component tokens live, or switch to solid surfaces and compact density.',
    },
    {
      path: '/blocks',
      title: 'Building blocks',
      body: 'Copyable application layouts and transactional flows built from Hyalo primitives.',
    },
    {
      path: '/components',
      title: 'Components',
      body: `Browse all ${this.componentCount} documented components with live previews, accessibility notes and APIs.`,
    },
  ];

  protected readonly features = [
    {
      title: 'Glass as a material',
      body: 'One material input on every surface: clear, frosted, tinted or solid. It turns solid by itself when blur would hurt.',
    },
    {
      title: 'Accessible behaviour',
      body: 'Tabs, select and accordion run on Angular Aria. Dialogs, drawers and popovers use the CDK focus tools.',
    },
    {
      title: 'Motion with manners',
      body: 'Shared timing tokens, GSAP only if you want it, and nothing that ignores reduced motion.',
    },
    {
      title: 'Ready for RTL',
      body: 'Logical properties everywhere, start and end placements, and icons that know when to mirror.',
    },
  ];

  protected readonly usage = `import { HyButton } from '@hyalo/angular/button';
import { HY_CARD } from '@hyalo/angular/card';

@Component({
  imports: [HyButton, HY_CARD],
  template: \`
    <hy-card>
      <h3 hyCardHeader>Calibre 7</h3>
      <p>Hand-wound, 42 mm.</p>
      <div hyCardFooter><button hyButton>Reserve</button></div>
    </hy-card>
  \`,
})
export class Product {}`;

  protected readonly config = `// app.config.ts
providers: [
  provideHyalo({
    material: 'frosted',
    gsap: () => import('gsap').then((m) => m.gsap),
  }),
]`;
}
