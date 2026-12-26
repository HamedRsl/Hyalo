import {
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  type Signal,
  type WritableSignal,
} from '@angular/core';

interface VisibleTarget {
  /** Null until the observer has reported. */
  readonly intersects: WritableSignal<boolean | null>;
  subscriptions: number;
}

interface DocumentVisibility {
  observe(host: Element, initial: boolean): { visible: Signal<boolean>; release(): void };
}

const documents = new WeakMap<Document, DocumentVisibility>();

/** One default-threshold viewport observer and visibility listener per active document. */
function visibilityForDocument(doc: Document): DocumentVisibility {
  const existing = documents.get(doc);
  if (existing) return existing;

  const targets = new Map<Element, VisibleTarget>();
  const documentVisible = signal(doc.visibilityState !== 'hidden');
  const updateDocument = (): void => documentVisible.set(doc.visibilityState !== 'hidden');
  const Observer = doc.defaultView?.IntersectionObserver;
  const deliver = (entries: readonly IntersectionObserverEntry[]): void => {
    for (const entry of entries) targets.get(entry.target)?.intersects.set(entry.isIntersecting);
  };
  const observer = Observer ? new Observer(deliver) : null;
  doc.addEventListener('visibilitychange', updateDocument);

  const state: DocumentVisibility = {
    observe(host, initial) {
      let target = targets.get(host);
      if (!target) {
        target = { intersects: signal<boolean | null>(observer ? null : true), subscriptions: 0 };
        targets.set(host, target);
        observer?.observe(host);
      }
      target.subscriptions++;
      const entry = target;
      const visible = computed(() => (entry.intersects() ?? initial) && documentVisible());
      let released = false;
      return {
        visible,
        release() {
          if (released) return;
          released = true;
          if (--entry.subscriptions) return;
          // Drain queued changes for other live targets before releasing this one.
          if (observer) deliver(observer.takeRecords());
          targets.delete(host);
          if (targets.size) observer?.unobserve(host);
          else {
            observer?.disconnect();
            doc.removeEventListener('visibilitychange', updateDocument);
            documents.delete(doc);
          }
        },
      };
    },
  };
  documents.set(doc, state);
  return state;
}

/**
 * A static SSR state keeps browser measurements out of the hydration structure.
 * `initial` is the value on the server and until the first measurement.
 */
export function injectHyVisibility(initial = false): Signal<boolean> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destroy = inject(DestroyRef);
  const observed = signal<Signal<boolean> | null>(null);
  afterNextRender(() => {
    const subscription = visibilityForDocument(host.ownerDocument).observe(host, initial);
    observed.set(subscription.visible);
    destroy.onDestroy(subscription.release);
  });
  return computed(() => observed()?.() ?? initial);
}
