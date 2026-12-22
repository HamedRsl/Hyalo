import { InjectionToken, type Provider } from '@angular/core';

export interface HyRemoteIconSource {
  readonly url: string;
  readonly mirrorRtl?: boolean;
}

type HyRemoteIconSources = Readonly<Record<string, HyRemoteIconSource>>;

export const HY_REMOTE_ICONS = new InjectionToken<readonly HyRemoteIconSources[]>(
  'HY_REMOTE_ICONS',
);

/** Registers SVG URLs by qualified name, such as `brand:mark`. */
export function provideHyaloRemoteIcons(sources: HyRemoteIconSources): Provider {
  for (const name of Object.keys(sources)) {
    if (!/^[\w-]+:[\w-]+$/.test(name)) throw new Error('Remote icon names require a namespace.');
  }
  return { provide: HY_REMOTE_ICONS, multi: true, useValue: sources };
}
