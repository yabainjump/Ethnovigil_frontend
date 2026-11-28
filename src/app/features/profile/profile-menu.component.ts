import { Component, inject } from '@angular/core';
import { IonIcon, IonItem, IonLabel, IonList, PopoverController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { bookOutline, downloadOutline, locationOutline, logOutOutline, syncOutline } from 'ionicons/icons';

/** Choix renvoyé par le menu : une adresse à ouvrir, ou la fermeture de session. */
export type ProfileMenuChoice = '/sync' | '/data-export' | '/localities-admin' | '/terms-admin' | 'logout';

/**
 * Menu ⋮ de la page Profil : ce que contenait l'ancien onglet « Plus ». Ouvert par `PopoverController`, il se ferme
 * en renvoyant le choix ; c'est la page qui navigue.
 */
@Component({
  selector: 'app-profile-menu',
  imports: [IonList, IonItem, IonIcon, IonLabel],
  template: `
    <ion-list lines="none" class="profile-menu" aria-label="Menu du profil">
      <ion-item button [detail]="false" (click)="choose('/sync')"><ion-icon slot="start" name="sync-outline" aria-hidden="true" /><ion-label>Synchronisation</ion-label></ion-item>
      <ion-item button [detail]="false" (click)="choose('/data-export')"><ion-icon slot="start" name="download-outline" aria-hidden="true" /><ion-label>Export et sauvegarde</ion-label></ion-item>
      @if (isAdmin) {
        <ion-item button [detail]="false" (click)="choose('/localities-admin')"><ion-icon slot="start" name="location-outline" aria-hidden="true" /><ion-label>Localités proposées</ion-label></ion-item>
        <ion-item button [detail]="false" (click)="choose('/terms-admin')"><ion-icon slot="start" name="book-outline" aria-hidden="true" /><ion-label>Dictionnaire des termes</ion-label></ion-item>
      }
      <ion-item button [detail]="false" class="menu-separated" (click)="choose('logout')"><ion-icon slot="start" name="log-out-outline" color="danger" aria-hidden="true" /><ion-label color="danger">Fermer la session</ion-label></ion-item>
    </ion-list>
  `,
})
export class ProfileMenuComponent {
  /** Fourni par `componentProps` à l'ouverture : les outils d'administration ne sont proposés qu'à l'administrateur. */
  isAdmin = false;
  private readonly popovers = inject(PopoverController);

  constructor() { addIcons({ syncOutline, downloadOutline, locationOutline, bookOutline, logOutOutline }); }

  choose(choice: ProfileMenuChoice): void { void this.popovers.dismiss(choice, 'select'); }
}
