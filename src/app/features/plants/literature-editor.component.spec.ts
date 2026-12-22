import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { AiExtractionService } from '../../core/services/ai-extraction.service';
import { AiSynthesisService } from '../../core/services/ai-synthesis.service';
import { LiteratureService } from '../../core/services/literature.service';
import { TermDictionaryService } from '../../core/services/term-dictionary.service';
import { LiteratureEditorComponent } from './literature-editor.component';

/**
 * Décision de revue sans motif (constat du guide vidéo, 13 décembre 2026) : le refus s'affichait en bas de carte,
 * loin du bouton cliqué, et le clic paraissait sans effet. Ces tests gardent qu'il se lit désormais sous le champ,
 * que le réviseur y est ramené, et que rien ne part vers le serveur.
 */
function plant(): BotanicalSpeciesDetail {
  return {
    id: 'species-1', scientificName: 'Psidium guajava',
    bibliography: [{ id: 'source-1', review_status: 'pending', title: 'Une référence', official_url: 'https://doi.org/10.1/x' }],
    assertions: [{ id: 'assertion-1', verification_status: 'pending', statement: 'Activité antibactérienne in vitro.', category: 'therapeutic_indication', evidence_nature: 'experimental' }],
  } as unknown as BotanicalSpeciesDetail;
}

function render() {
  const literature = { reviewAssertion: vi.fn().mockResolvedValue({}), reviewSource: vi.fn().mockResolvedValue({}) };
  const synthesis = { overview: vi.fn().mockResolvedValue(null), review: vi.fn().mockResolvedValue({}) };
  TestBed.configureTestingModule({
    imports: [LiteratureEditorComponent],
    providers: [
      { provide: LiteratureService, useValue: literature },
      { provide: AiExtractionService, useValue: { overview: vi.fn().mockRejectedValue(new Error('indisponible')) } },
      { provide: AiSynthesisService, useValue: synthesis },
      { provide: TermDictionaryService, useValue: { active: () => [] } },
    ],
  });
  const fixture = TestBed.createComponent(LiteratureEditorComponent);
  fixture.componentRef.setInput('plant', plant());
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  // Sous jsdom, `ion-input` n'est pas chargé : on lui prête les deux méthodes que le navigateur lui donne.
  const field = host.querySelector('ion-input') as HTMLElement & { setFocus: () => Promise<void> };
  field.setFocus = vi.fn().mockResolvedValue(undefined);
  field.scrollIntoView = vi.fn();
  const button = (label: string) => Array.from(host.querySelectorAll('ion-button')).find((b) => b.textContent?.trim() === label) as HTMLElement;
  return { fixture, component: fixture.componentInstance, host, field, button, literature, synthesis };
}

describe('base bibliographique — décision sans motif', () => {
  it('n’envoie rien, écrit le refus sous le champ du motif et y ramène le réviseur', async () => {
    const { fixture, component, host, field, button, literature } = render();
    button('Valider').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(literature.reviewAssertion).not.toHaveBeenCalled();
    const alert = host.querySelector('.note-error[role="alert"]');
    expect(alert?.textContent).toContain('motif de décision');
    // Le refus suit le champ, avant la première liste, et non en bas de carte.
    expect(host.querySelector('app-field-label')?.nextElementSibling).toBe(alert);
    expect(field.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    expect(field.setFocus).toHaveBeenCalled();
    expect(component.error()).toBe('');
  });

  it('refuse aussi un motif d’espaces ou de deux lettres, pour une référence comme pour une synthèse', async () => {
    const { component, literature, synthesis } = render();
    component.reviewNote.setValue('   ');
    await component.reviewSource('source-1', 'accepted');
    component.reviewNote.setValue(' ok ');
    await component.decideSynthesis('run-1', 'accepted');
    expect(literature.reviewSource).not.toHaveBeenCalled();
    expect(synthesis.review).not.toHaveBeenCalled();
    expect(component.noteError()).toContain('3 caractères');
  });

  it('efface un ancien succès, pour ne pas laisser croire que le second clic a abouti', async () => {
    const { component } = render();
    component.message.set('Affirmation validée.');
    await component.reviewAssertion('assertion-1', 'accepted');
    expect(component.message()).toBe('');
  });

  it('lève le refus dès que le motif suffit, pas avant', async () => {
    const { component } = render();
    await component.reviewAssertion('assertion-1', 'accepted');
    component.reviewNote.setValue('Lu');
    expect(component.noteError()).not.toBe('');
    component.reviewNote.setValue('Lu.');
    expect(component.noteError()).toBe('');
  });

  it('envoie la décision avec le motif nettoyé quand il suffit', async () => {
    const { component, field, literature } = render();
    const changed = vi.fn();
    component.changed.subscribe(changed);
    component.reviewNote.setValue('  Passage retrouvé dans le résumé.  ');
    await component.reviewAssertion('assertion-1', 'accepted');
    expect(literature.reviewAssertion).toHaveBeenCalledWith('species-1', 'assertion-1', 'accepted', 'Passage retrouvé dans le résumé.');
    expect(component.message()).toBe('Affirmation validée.');
    expect(component.noteError()).toBe('');
    expect(field.setFocus).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
  });
});
