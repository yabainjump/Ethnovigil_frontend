import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ConsoleConfirmComponent } from './console-confirm.component';

/**
 * La console n'utilise plus la boîte d'Ionic : ces trois cas gardent la règle qui compte, « seul Confirmer
 * confirme », quelle que soit la façon dont la boîte se referme.
 */
function build() {
  TestBed.resetTestingModule();
  const fixture = TestBed.createComponent(ConsoleConfirmComponent);
  fixture.detectChanges();
  const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
  return { fixture, component: fixture.componentInstance, dialog };
}

/** L'événement `close` part dans une tâche à part : on la laisse passer. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('demande de confirmation de la console', () => {
  it('affiche la question et rend vrai sur Confirmer', async () => {
    const { component, dialog } = build();
    const answer = component.ask('Publier ce paquet ?', 'Les téléphones le téléchargeront.');
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Publier ce paquet ?');
    expect(dialog.textContent).toContain('Les téléphones le téléchargeront.');
    component.answer(true);
    await expect(answer).resolves.toBe(true);
    expect(dialog.open).toBe(false);
  });

  it('rend faux sur Annuler', async () => {
    const { component } = build();
    const answer = component.ask('Changer ce rôle ?', 'Le compte changera de droits.');
    component.answer(false);
    await expect(answer).resolves.toBe(false);
  });

  it('rend faux quand la boîte se referme sans réponse, par Échap ou clic hors du cadre', async () => {
    const { component, dialog } = build();
    const answer = component.ask('Changer ce rôle ?', 'Le compte changera de droits.');
    dialog.close();
    await settled();
    await expect(answer).resolves.toBe(false);
  });
});
