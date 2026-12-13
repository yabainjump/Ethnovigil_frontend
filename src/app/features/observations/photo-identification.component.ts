import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { IonButton, IonSpinner } from '@ionic/angular';
import {
  PHOTO_LEVEL_LABELS, PHOTO_STATUS_LABELS, PHOTO_VIEW_LABELS, photoIdentificationBlocker, photoIdentificationError,
  photoQuotaLabel, type PhotoIdentificationOverview,
} from '../../core/models/ai-photo.model';
import type { BotanicalPhoto } from '../../core/models/observation.model';
import { AiPhotoService } from '../../core/services/ai-photo.service';
import { ConnectivityService } from '../../core/services/connectivity.service';

/**
 * J11 (ADR-0035) : l'identification assistée, telle qu'un enquêteur la voit devant sa plante.
 *
 * Ce composant ne s'affiche **que** si l'accord du répondant est coché pour cette observation (point 14). Sans lui,
 * il ne rend rien du tout : pas un bouton grisé, pas une explication, rien. Un bouton grisé serait une invitation à
 * aller chercher l'accord après coup, ce que l'ADR refuse.
 *
 * Il ne montre jamais une piste comme une identification : l'avertissement du point 9 accompagne chaque réponse, et
 * c'est le serveur qui le fournit, pour qu'on ne puisse pas l'oublier ici.
 */
@Component({
  selector: 'app-photo-identification',
  templateUrl: './photo-identification.component.html',
  styleUrl: './photo-identification.component.scss',
  imports: [DatePipe, DecimalPipe, IonButton, IonSpinner],
})
export class PhotoIdentificationComponent {
  /** Vide tant que l'observation n'est pas enregistrée : il n'y a alors rien à analyser. */
  readonly observationId = input<string>('');
  readonly photos = input<readonly BotanicalPhoto[]>([]);
  /** Point 14 : sans accord, ce composant ne rend rien. */
  readonly consent = input<boolean>(false);

  private readonly api = inject(AiPhotoService);
  private readonly connectivity = inject(ConnectivityService);
  readonly levels = PHOTO_LEVEL_LABELS;
  readonly statuses = PHOTO_STATUS_LABELS;
  readonly views = PHOTO_VIEW_LABELS;
  readonly overview = signal<PhotoIdentificationOverview | null>(null);
  readonly selected = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  /**
   * Point 6 : la confirmation qu'aucune personne n'apparaît sur la photographie. Elle est demandée une fois par
   * session d'écran, et non à chaque envoi : la répéter à chaque photo la ferait cocher sans la lire.
   */
  readonly confirmedNoPerson = signal(false);

  /** Les seules photographies envoyables : une vue botanique, déjà transférée au serveur. */
  readonly analysable = computed(() => {
    const views = this.overview()?.botanicalViews ?? [];
    return this.photos().filter((photo) => views.includes(photo.type) && photo.transferStatus === 'uploaded');
  });

  readonly photo = computed(() => this.analysable().find((item) => item.id === this.selected()) ?? null);

  /** Pourquoi la demande n'est pas possible, ou chaîne vide. Lancement ou empêchement, jamais les deux. */
  readonly blocker = computed(() => photoIdentificationBlocker({
    online: this.connectivity.online(),
    overview: this.overview(),
    photo: this.photo(),
    saved: Boolean(this.observationId()),
    confirmedNoPerson: this.confirmedNoPerson(),
  }));

  readonly quotaLabel = computed(() => {
    const quota = this.overview()?.quota;
    return quota ? photoQuotaLabel(quota) : '';
  });

  readonly runs = computed(() => {
    const photoId = this.selected();
    const runs = this.overview()?.runs ?? [];
    return photoId ? runs.filter((run) => run.photoId === photoId) : runs;
  });

  constructor() {
    effect(() => {
      const id = this.observationId();
      // L'état n'est demandé que si l'accord est donné : sans lui, la route répond 403, et à juste titre.
      if (!id || !this.consent() || !this.connectivity.online()) { this.overview.set(null); return; }
      void this.load(id);
    });
  }

  async load(observationId = this.observationId()): Promise<void> {
    if (!observationId) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const overview = await this.api.overview(observationId);
      this.overview.set(overview);
      const first = this.analysable()[0];
      if (!this.photo() && first) this.selected.set(first.id);
    } catch (failure) {
      this.overview.set(null);
      this.error.set(photoIdentificationError(failure as { status?: number }));
    } finally {
      this.busy.set(false);
    }
  }

  async start(): Promise<void> {
    const photo = this.photo();
    if (!photo || this.blocker()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await this.api.start(this.observationId(), photo.id);
      this.message.set('Analyse demandée. La réponse arrive dans un instant : rechargez l’état.');
      await this.load();
    } catch (failure) {
      this.error.set(photoIdentificationError(failure as { status?: number }));
    } finally {
      this.busy.set(false);
    }
  }
}
