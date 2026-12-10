import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { AuthSessionService, type SessionUser } from '../../core/services/auth-session.service';
import { LandingScienceComponent } from './landing-science.component';
import { LANDING_THEME_COLOR, LANDING_TITLE, LandingPage } from './landing.page';

const collector: SessionUser = { id: 'u1', email: null, phoneE164: '+237690000000', displayName: 'Enquêteur', role: 'collector' };

async function render(user: SessionUser | null) {
  TestBed.configureTestingModule({
    imports: [LandingPage],
    providers: [provideRouter([]), { provide: AuthSessionService, useValue: { user: signal(user) } }],
  });
  const fixture = TestBed.createComponent(LandingPage);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const links = (href: string) => root.querySelectorAll(`a[href="${href}"]`).length;
  return { fixture, root, links, component: fixture.componentInstance };
}

// Le premier rendu complet (neuf composants, icônes Ionic) peut dépasser 5 s quand toute la suite tourne en parallèle.
describe('page d’accueil publique', { timeout: 20_000 }, () => {
  it('présente l’outil et mène un visiteur vers la connexion et l’inscription', async () => {
    const { root, links } = await render(null);
    expect(root.querySelector('h1')?.textContent).toContain('De l’observation à la connaissance scientifique');
    expect(links('/auth/login')).toBeGreaterThan(0);
    expect(links('/auth/register')).toBeGreaterThan(0);
    expect(links('/dashboard')).toBe(0);
    expect(root.textContent).toContain('Notice scientifique et réglementaire');
  });

  it('propose l’accès à son espace à une session ouverte, sans inscription', async () => {
    const { root, links } = await render(collector);
    expect(links('/dashboard')).toBeGreaterThan(0);
    expect(links('/auth/register')).toBe(0);
    expect(root.textContent).toContain('Accéder à mon espace');
  });

  it('pilote l’écran du téléphone depuis les onglets du parcours, à la souris et au clavier', async () => {
    const { fixture, root } = await render(null);
    const tab = (id: string) => root.querySelector<HTMLButtonElement>(`#tab-${id}`)!;
    const journey = root.querySelector('#parcours')!;

    tab('harmoniser').click();
    fixture.detectChanges();
    expect(tab('harmoniser').getAttribute('aria-selected')).toBe('true');
    expect(tab('collecter').getAttribute('aria-selected')).toBe('false');
    expect(journey.querySelector('app-landing-phone')?.textContent).toContain('Harmoniser les termes');

    root.querySelector('[role="tablist"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(tab('analyser').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('analyser'));

    root.querySelector('[role="tablist"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(tab('collecter').getAttribute('aria-selected')).toBe('true');
  });

  it('déroule le menu mobile puis le referme après le choix d’une section', async () => {
    const { fixture, root } = await render(null);
    const menu = root.querySelector<HTMLElement>('#lp-menu')!;
    const toggle = root.querySelector<HTMLButtonElement>('button[aria-controls="lp-menu"]')!;
    expect(menu.hidden).toBe(true);

    toggle.click();
    fixture.detectChanges();
    expect(menu.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    menu.querySelector<HTMLAnchorElement>('a[href="#rigueur"]')!.click();
    fixture.detectChanges();
    expect(menu.hidden).toBe(true);
  });

  it('donne son titre et la couleur de sa barre au document le temps de la visite', async () => {
    const { component } = await render(null);
    const appColor = Object.assign(document.createElement('meta'), { name: 'theme-color', content: '#ebfef6' });
    document.head.appendChild(appColor);
    const themeColor = () => document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content;
    component.ionViewWillEnter();
    expect(document.title).toBe(LANDING_TITLE);
    expect(themeColor()).toBe(LANDING_THEME_COLOR);
    component.ionViewWillLeave();
    expect(document.title).toBe('EthnoVigil');
    expect(themeColor()).toBe('#ebfef6');
    appColor.remove();
  });
});

describe('démonstration de normalisation de la page d’accueil', () => {
  function create() {
    TestBed.configureTestingModule({ imports: [LandingScienceComponent] });
    const fixture = TestBed.createComponent(LandingScienceComponent);
    fixture.detectChanges();
    const text = () => { fixture.detectChanges(); return (fixture.nativeElement as HTMLElement).textContent ?? ''; };
    return { component: fixture.componentInstance, text };
  }

  it('propose le terme du dictionnaire de départ sans toucher au terme rapporté', () => {
    const { component, text } = create();
    expect(component.proposal()?.term.label).toBe('Douleur abdominale');

    component.setTerm('la tête tourne');
    expect(component.proposal()?.term.label).toBe('Vertiges');
    expect(component.term()).toBe('la tête tourne');
    expect(text()).toContain('Vertiges');
  });

  it('ne propose rien plutôt qu’un terme trompeur', () => {
    const { component, text } = create();
    component.setTerm('zzz qwerty');
    expect(component.proposal()).toBeUndefined();
    expect(text()).toContain('Aucune proposition');
  });

  it('efface la décision quand le terme change et borne la saisie', () => {
    const { component, text } = create();
    component.decision.set('accepted');
    expect(text()).toContain('« Douleur abdominale » est enregistré à côté de la parole d’origine');

    component.setTerm('x'.repeat(500));
    expect(component.decision()).toBeNull();
    expect(component.term()).toHaveLength(120);
  });
});

describe('racine du site web', { timeout: 20_000 }, () => {
  it('affiche la page d’accueil à un visiteur non connecté', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: AuthSessionService, useValue: { user: signal(null) } }],
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/', LandingPage);
    expect(page).toBeInstanceOf(LandingPage);
  });
});
