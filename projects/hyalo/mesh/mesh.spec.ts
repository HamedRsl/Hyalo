import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyMesh } from './mesh';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyMesh],
  template: `<hy-mesh [animated]="animated()"><p>Ambient surface</p></hy-mesh>`,
})
class Host {
  readonly animated = signal(true);
}

describe('HyMesh', () => {
  it('renders projected content and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const content = fixture.nativeElement.querySelector('.content') as HTMLElement | null;
    expect(content?.textContent).toContain('Ambient surface');

    await expectNoAxeViolations(fixture.nativeElement);
  });
});
