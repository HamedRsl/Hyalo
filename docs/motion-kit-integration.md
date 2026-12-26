# Independent Hyalo Motion adapter

The existing motion service and its gesture utilities remain compatible. Applications that opt into the new standalone `@hyalo/motion` package can register it by a static dynamic import, preserving the no-Motion dependency and bundle boundary for ordinary Hyalo consumers.

```ts
import { provideHyaloMotion, HyMotionDirective } from '@hyalo/angular/motion';

// app.config.ts
providers: [provideHyaloMotion({ load: () => import('@hyalo/motion') })];

// standalone component imports: [HyMotionDirective]
```

```html
<button hyMotion="spring-pop" motionTrigger="press" [motionDuration]="300">Save</button>
```

Triggers: manual (template reference and play(), which can be called before the first render), enter, hover, press (native click including keyboard), focus, in-view. The loader is shared per provider injector. DOM work is browser-render-only; stale imports cannot apply to replaced or destroyed hosts. Runtime errors are available through (motionError). CSS classes can be imported directly from the independent package. The package is not required for Hyalo itself, and the adapter is still on the v1 development branch.
