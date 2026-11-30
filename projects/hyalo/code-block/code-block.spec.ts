import { Clipboard } from '@angular/cdk/clipboard';
import { TestBed } from '@angular/core/testing';
import { HyLocale } from '@hyalo/angular/core';
import { HyCodeBlock } from './code-block';
import { expectNoAxeViolations } from '../src/testing/axe';
describe('HyCodeBlock', () => {
  it('renders source as text and announces copy without moving focus', async () => {
    const copy = vi.fn(() => true);
    TestBed.configureTestingModule({ providers: [{ provide: Clipboard, useValue: { copy } }] });
    const fixture = TestBed.createComponent(HyCodeBlock);
    fixture.componentRef.setInput('code', '<script>alert(1)</script>');
    fixture.componentRef.setInput('label', 'Import');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('script')).toBeNull();
    expect(fixture.nativeElement.querySelector('code').textContent).toBe(
      '<script>alert(1)</script>',
    );
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    expect(copy).toHaveBeenCalledWith('<script>alert(1)</script>');
    expect(fixture.nativeElement.querySelector('[role=status]').textContent).toBe('Copied');
    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('follows the Hyalo locale for its built-in text and accepts label overrides', async () => {
    TestBed.inject(HyLocale).setLocale('fa');
    const fixture = TestBed.createComponent(HyCodeBlock);
    fixture.componentRef.setInput('code', 'const a = 1;');
    fixture.componentRef.setInput('samples', [
      { code: 'const a = 1;', language: 'text', label: 'TS' },
      { code: 'var a = 1;', language: 'text', label: 'JS' },
    ]);
    fixture.componentRef.setInput('labels', { languages: 'انتخاب زبان' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('figcaption')!.textContent).toContain('نمونه کد');
    expect(element.querySelector('hy-copy button')!.getAttribute('aria-label')).toBe('کپی نمونه کد');
    expect(element.querySelector('[role=group]')!.getAttribute('aria-label')).toBe('انتخاب زبان');
  });
});
