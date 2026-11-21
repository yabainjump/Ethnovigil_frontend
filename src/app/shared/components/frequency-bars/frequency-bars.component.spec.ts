import { TestBed } from '@angular/core/testing';
import { FrequencyBarsComponent } from './frequency-bars.component';

describe('FrequencyBarsComponent', () => {
  it('shows counts and shares as readable French text and limits the visible rows', () => {
    const fixture = TestBed.createComponent(FrequencyBarsComponent);
    fixture.componentRef.setInput('title', 'Systèmes');
    fixture.componentRef.setInput('limit', 2);
    fixture.componentRef.setInput('items', [{ label: 'Digestif', count: 1200, share: 0.667 }, { label: 'Hépatique', count: 600, share: 0.333 }, { label: 'Cutané', count: 1, share: 0 }]);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Digestif'); expect(text).toContain('1 200'); expect(text).toContain('66,7 %');
    expect(text).not.toContain('Cutané');
    expect(fixture.componentInstance.width({ label: 'x', count: 600 })).toBe(50);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.more')!.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Cutané');
  });
});
