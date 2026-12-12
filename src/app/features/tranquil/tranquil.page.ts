import { Component, ViewEncapsulation, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ConsoleIconComponent, type ConsoleIconName } from './console-icon.component';

interface ConsoleLink { path: string; label: string; icon: ConsoleIconName }

/**
 * Coque de la console d'administration (ADR-0032, `design.md` § Console `/tranquil`).
 *
 * Elle vit hors des onglets : pas de barre inférieure, une colonne latérale et une zone de contenu. Les styles sont
 * déclarés une seule fois ici, sans encapsulation, sous `.tranquil-console` : les six sections les partagent.
 *
 * Écrite en **Angular seul** : aucun composant d'Ionic, ni `ion-content`, ni `ion-icon`, ni boîte de dialogue
 * d'Ionic. Le défilement, les icônes et les confirmations sont portés par cette page et ses deux petits composants.
 * L'application de terrain, elle, reste entièrement Ionic.
 */
@Component({
  selector: 'app-tranquil',
  templateUrl: './tranquil.page.html',
  styleUrl: './tranquil.page.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ConsoleIconComponent],
})
export class TranquilPage {
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);

  readonly sections: ConsoleLink[] = [
    { path: '/tranquil', label: "Vue d'ensemble", icon: 'grid' },
    { path: '/tranquil/comptes', label: 'Comptes', icon: 'people' },
    { path: '/tranquil/revues', label: 'Revues', icon: 'list' },
    { path: '/tranquil/calcul', label: 'Calcul', icon: 'flask' },
    { path: '/tranquil/synchronisation', label: 'Synchronisation', icon: 'sync' },
    { path: '/tranquil/journal', label: 'Journal', icon: 'time' },
  ];

  /** Écrans d'administration qui existaient déjà et restent à leur place (ADR-0032, point 3). */
  readonly existing: ConsoleLink[] = [
    { path: '/localities-admin', label: 'Localités', icon: 'location' },
    { path: '/terms-admin', label: 'Dictionnaire', icon: 'book' },
    { path: '/catalog-admin', label: 'Catalogue', icon: 'leaf' },
  ];

  readonly displayName = this.auth.user()?.displayName ?? '';

  leave(): void { void this.router.navigate(['/dashboard']); }
}
