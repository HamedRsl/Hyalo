import { Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { TabContent } from '@angular/aria/tabs';
import { HY_PLAIN_TABS } from '@hyalo/angular/tabs';

@Component({
  selector: 'app-root',
  imports: [HY_PLAIN_TABS, TabContent],
  template: `<hy-tabs [(selected)]="selected">
    <hy-tab value="a" label="First"><ng-template ngTabContent>First</ng-template></hy-tab>
    <hy-tab value="b" label="Second"><ng-template ngTabContent>Second</ng-template></hy-tab>
  </hy-tabs>`,
})
class App {
  readonly selected = signal<string | undefined>('a');
}
void bootstrapApplication(App);
