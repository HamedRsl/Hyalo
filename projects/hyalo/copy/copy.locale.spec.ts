import { Component, ɵsetDocument } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_COPY_MESSAGES, HyCopy } from './copy';

const german = [localeMessages('de', HY_COPY_MESSAGES, { label: 'Kopieren' })];

@Component({
  selector: 'hy-copy-locale-ssr',
  imports: [HyCopy],
  template: `<hy-copy text="x" />`,
})
class Host {}

describe('HyCopy app locale messages', () => {
  it('reads an app language and lets the label input win', async () => {
    TestBed.configureTestingModule({
      providers: [provideHyalo({ locale: 'de', messages: german })],
    });
    const fixture = TestBed.createComponent(HyCopy);
    fixture.componentRef.setInput('text', 'x');
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.getAttribute('aria-label')).toBe('Kopieren');

    TestBed.inject(HyLocale).setLocale('fa');
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('کپی');

    TestBed.inject(HyLocale).setLocale('de');
    fixture.componentRef.setInput('label', 'Link kopieren');
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('Link kopieren');
  });

  it('renders the app language on the server', async () => {
    const globals = Object.getOwnPropertyDescriptors(globalThis);
    const accessors = new Map<string, unknown>();
    for (const [key, descriptor] of Object.entries(globals))
      if (descriptor.get && descriptor.set) accessors.set(key, Reflect.get(globalThis, key));
    const browserDocument = document;
    let html: string;
    try {
      html = await renderApplication(
        (context) =>
          bootstrapApplication(
            Host,
            {
              providers: [
                provideServerRendering(),
                provideHyalo({ locale: 'de', messages: german }),
              ],
            },
            context,
          ),
        {
          document:
            '<!DOCTYPE html><html><body><hy-copy-locale-ssr></hy-copy-locale-ssr></body></html>',
          url: 'http://localhost/',
          allowedHosts: ['localhost'],
        },
      );
    } finally {
      for (const [key, value] of accessors)
        if (Reflect.get(globalThis, key) !== value) Reflect.set(globalThis, key, value);
      for (const key of Object.getOwnPropertyNames(globalThis))
        if (!(key in globals)) Reflect.deleteProperty(globalThis, key);
      for (const [key, descriptor] of Object.entries(globals))
        if (descriptor.configurable || descriptor.writable)
          Object.defineProperty(globalThis, key, descriptor);
      ɵsetDocument(browserDocument);
    }
    const button = new DOMParser().parseFromString(html, 'text/html').querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('Kopieren');
  });
});
