import { ɵinjectLocaleMessages } from '@hyalo/angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { HyMotion, injectHyVisibility } from '@hyalo/angular/motion';

export const HY_MESH_MESSAGES = {
  en: {
    pauseLabel: 'Pause background',
    playLabel: 'Play background',
    disabledLabel: 'Animation disabled',
  },
  fa: {
    pauseLabel: 'توقف پویانمایی پس‌زمینه',
    playLabel: 'پخش پویانمایی پس‌زمینه',
    disabledLabel: 'پویانمایی غیرفعال است',
  },
};
/** Ambient backdrop. Content stays in a separate, stationary layer. */
@Component({
  selector: 'hy-mesh',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-animate]': 'moving()', '[attr.data-enabled]': 'allowed() && animated()' },
  templateUrl: './mesh.html',
  styleUrl: './mesh.css',
})
export class HyMesh {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_MESH_MESSAGES);
  private readonly motion = inject(HyMotion);
  private readonly visible = injectHyVisibility();
  readonly animated = input(false, { transform: booleanAttribute });
  readonly pauseLabel = input<string>();
  readonly playLabel = input<string>();
  readonly disabledLabel = input<string>();
  protected readonly paused = signal(false);
  protected readonly allowed = computed(() => this.motion.enabled());
  protected readonly moving = computed(
    () => this.animated() && !this.paused() && this.motion.enabled() && this.visible(),
  );
}
