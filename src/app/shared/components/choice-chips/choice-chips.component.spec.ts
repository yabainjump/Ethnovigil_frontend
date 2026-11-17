import { TestBed } from '@angular/core/testing';
import { ChoiceChipsComponent } from './choice-chips.component';

describe('ChoiceChipsComponent', () => {
  it('toggles values and keeps exclusive choices alone', () => {
    const fixture = TestBed.createComponent(ChoiceChipsComponent);
    fixture.componentRef.setInput('label', 'Conséquences');
    fixture.componentRef.setInput('options', [['none', 'Aucune'], ['treatment', 'Traitement'], ['hospitalization', 'Hospitalisation']]);
    fixture.componentRef.setInput('exclusive', ['none']);
    const changes: string[][] = [];
    fixture.componentInstance.registerOnChange((value) => changes.push(value));
    fixture.detectChanges();

    fixture.componentInstance.toggle('treatment');
    fixture.componentInstance.toggle('hospitalization');
    fixture.componentInstance.toggle('none');
    fixture.componentInstance.toggle('treatment');
    fixture.componentInstance.toggle('treatment');

    expect(changes).toEqual([['treatment'], ['treatment', 'hospitalization'], ['none'], ['treatment'], []]);
    fixture.componentInstance.writeValue(['hospitalization']);
    fixture.detectChanges();
    const pressed = Array.from(fixture.nativeElement.querySelectorAll('button[aria-pressed="true"]') as NodeListOf<HTMLElement>).map((item) => item.textContent?.trim());
    expect(pressed).toEqual(['✓ Hospitalisation']);
  });
});
