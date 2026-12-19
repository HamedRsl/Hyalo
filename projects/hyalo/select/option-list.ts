/** @internal */
export function ɵoptionKey({ key, value }: { key?: string | number; value: unknown }): string {
  if (
    key === undefined &&
    ((typeof value === 'object' && value !== null) || typeof value === 'function')
  )
    throw new Error('HySelect: object values require a stable option key');
  if (key !== undefined) return 'key:' + typeof key + ':' + String(key);
  return typeof value + ':' + String(value);
}

/** @internal */
export function ɵoptionRange(
  total: number,
  virtual: boolean,
  offset: number,
  itemHeight: number,
  viewport: number,
): { start: number; end: number; total: number } {
  if (!virtual) return { start: 0, end: total, total };
  const height = Math.max(1, itemHeight);
  const start = Math.min(Math.max(0, total - 1), Math.max(0, Math.floor(offset / height) - 2));
  return {
    start,
    end: Math.min(total, start + Math.ceil(Math.max(1, viewport) / height) + 4),
    total,
  };
}

/** @internal */
export function ɵnearOptionEnd(host: HTMLElement, itemHeight: number): boolean {
  return host.scrollTop + host.clientHeight >= host.scrollHeight - Math.max(1, itemHeight) * 2;
}

/** @internal */
export function ɵoptionOffset(index: number, itemHeight: number, viewport: number): number {
  return Math.max(0, index * Math.max(1, itemHeight) - Math.max(1, viewport) / 2);
}
