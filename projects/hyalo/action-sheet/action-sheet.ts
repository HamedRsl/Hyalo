import { ɵinjectLocaleMessages } from '@hyalo/angular/core';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { HyButton } from '@hyalo/angular/button';
import { HyIcon } from '@hyalo/angular/icon';
import type { HyAction } from '@hyalo/angular/core';
import { HyBottomSheetHost, type HyBottomSheetConfig } from '@hyalo/angular/bottom-sheet';
import { DestroyRef, effect, inject, model, signal } from '@angular/core';

export const HY_ACTION_SHEET_MESSAGES = {
  en: {
    cancelLabel: 'Cancel',
  },
  fa: {
    cancelLabel: 'لغو',
  },
};

export interface HySheetAction extends HyAction {
  readonly role?: 'default' | 'destructive' | 'cancel';
  readonly data?: unknown;
  readonly handler?: () => boolean | void | Promise<boolean | void>;
}
@Component({
  selector: 'hy-action-sheet',
  imports: [HyBottomSheetHost, HyButton, HyIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './action-sheet.html',
  styleUrl: './action-sheet.css',
})
export class HyActionSheet {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_ACTION_SHEET_MESSAGES);
  readonly open = model(false);
  readonly heading = input.required<string>();
  readonly description = input('');
  readonly actions = input.required<readonly HySheetAction[]>();
  readonly options = input<HyBottomSheetConfig>({
    breakpoints: [1],
    initialBreakpoint: 1,
    size: 'min(32rem, 85dvh)',
  });
  readonly cancelLabel = input<string>();
  readonly disabled = input(false);
  readonly closeOnSelect = input(true);
  readonly pending = signal<string | null>(null);
  readonly actionError = output<{ readonly action: HySheetAction; readonly error: unknown }>();
  private generation = 0;
  private destroyed = false;
  constructor() {
    const invalidate = (): void => {
      this.generation++;
      this.pending.set(null);
    };
    // A close and reopen in the same render turn can coalesce in an effect.
    // Model writes emit synchronously, so invalidate the closed action then.
    this.open.subscribe((open) => {
      if (!open) invalidate();
    });
    effect(() => {
      if (!this.open()) invalidate();
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.generation++;
    });
  }
  readonly selected = output<HySheetAction>();
  readonly dismissed = output<void>();
  protected readonly ordered = computed(() => [
    ...this.actions().filter((action) => action.role !== 'cancel'),
    ...this.actions().filter((action) => action.role === 'cancel'),
  ]);
  protected readonly hasCancel = computed(() => this.ordered().at(-1)?.role === 'cancel');
  async choose(action: HySheetAction): Promise<void> {
    if (this.disabled() || action.disabled || this.pending() || !this.open()) return;
    const generation = this.generation;
    this.pending.set(action.id);
    try {
      const result = action.handler ? await action.handler() : undefined;
      if (this.destroyed || generation !== this.generation || !this.open() || result === false)
        return;
      if (action.role !== 'cancel') this.selected.emit(action);
      // Output consumers may synchronously destroy or close this sheet.
      if (this.destroyed || generation !== this.generation || !this.open()) return;
      if (this.closeOnSelect() || action.role === 'cancel') this.open.set(false);
    } catch (error: unknown) {
      if (!this.destroyed && generation === this.generation)
        this.actionError.emit({ action, error });
    } finally {
      if (!this.destroyed && generation === this.generation) this.pending.set(null);
    }
  }
}
