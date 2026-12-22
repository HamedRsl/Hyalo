import { HyStatus } from './status';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import {
  ɵinjectLocaleMessages,
  HY_CONFIG,
  HyMaterialDirective,
  type HySize,
  type HyTone,
} from '@hyalo/angular/core';

export const HY_BADGE_MESSAGES = {
  en: {
    removeLabel: 'Remove',
  },
  fa: {
    removeLabel: 'حذف',
  },
};
@Component({
  selector: 'hy-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: HyMaterialDirective, inputs: ['hyMaterial: material'] }],
  host: { '[attr.data-tone]': 'tone()', '[attr.data-size]': 'size()' },
  templateUrl: './badge.html',
  styleUrl: './badge.css',
})
export class HyBadge {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_BADGE_MESSAGES);
  private readonly config = inject(HY_CONFIG);
  readonly tone = input<HyTone>(this.config.tone);
  readonly size = input<HySize>(this.config.size);
  readonly removable = input(false, { transform: booleanAttribute });
  readonly removeLabel = input<string>();
  readonly removed = output<void>();
}
/** A native toggle button for selectable filters. */
@Component({
  selector: 'hy-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: HyMaterialDirective, inputs: ['hyMaterial: material'] }],
  host: {
    '[attr.data-tone]': 'tone()',
    '[attr.data-size]': 'size()',
    '[attr.data-selected]': 'selected()',
  },
  templateUrl: './chip.html',
  styleUrls: ['./badge.css', './chip.css'],
})
export class HyChip {
  private readonly config = inject(HY_CONFIG);
  readonly tone = input<HyTone>(this.config.tone);
  readonly size = input<HySize>(this.config.size);
  readonly selected = model(false);
  readonly disabled = input(false, { transform: booleanAttribute });
}
export const HY_BADGE = [HyBadge, HyChip, HyStatus] as const;
