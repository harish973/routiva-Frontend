import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { FloatingTabBarComponent, PRIMARY_TABS } from './floating-tab-bar.component';

@Component({ template: '' })
class BlankPage {}

describe('FloatingTabBarComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FloatingTabBarComponent],
      providers: [
        provideRouter([{ path: 'tabs/:tab', component: BlankPage }]),
      ],
    });
  });

  it('renders five real links to the primary tabs', () => {
    const fixture = TestBed.createComponent(FloatingTabBarComponent);
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(PRIMARY_TABS.map((tab) => `/tabs/${tab.path}`));
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Home', 'Habits', 'Calendar', 'Insights', 'Profile']);
  });

  it('marks the current tab for assistive technology', async () => {
    const fixture = TestBed.createComponent(FloatingTabBarComponent);
    await TestBed.inject(Router).navigateByUrl('/tabs/insights');
    fixture.detectChanges();
    const current = fixture.nativeElement.querySelector('[aria-current="page"]') as HTMLElement;
    expect(current.textContent?.trim()).toBe('Insights');
  });
});
