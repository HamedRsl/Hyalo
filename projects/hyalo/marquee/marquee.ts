import { ɵinjectLocaleMessages } from '@hyalo/angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChildren,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HyMotion } from '@hyalo/angular/motion';

export const HY_MARQUEE_MESSAGES = {
  en: {
    label: 'Partners',
    pauseLabel: 'Pause animation',
    playLabel: 'Play animation',
  },
  fa: {
    label: 'همکاران',
    pauseLabel: 'توقف پویانمایی',
    playLabel: 'پخش پویانمایی',
  },
};
@Directive({ selector: 'ng-template[hyMarqueeItem]' })
export class HyMarqueeItem {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
@Component({
  selector: 'hy-marquee',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-running]': 'running()',
    '[attr.data-motion]': 'motionEnabled()',
    '[style.--hy-marquee-duration]': 'duration()',
    '[attr.data-reverse]': 'reverse()',
  },
  templateUrl: './marquee.html',
  styleUrl: './marquee.css',
})
export class HyMarquee {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_MARQUEE_MESSAGES);
  private readonly motion = inject(HyMotion);
  readonly label = input<string>();
  readonly duration = input('30s');
  readonly reverse = input(false, { transform: booleanAttribute });
  readonly pauseLabel = input<string>();
  readonly playLabel = input<string>();
  protected readonly paused = signal(false);
  protected readonly motionEnabled = computed(() => this.motion.enabled());
  protected readonly running = computed(() => this.motion.enabled() && !this.paused());
  protected readonly items = contentChildren(HyMarqueeItem);
}
export const HY_MARQUEE = [HyMarquee, HyMarqueeItem] as const;
