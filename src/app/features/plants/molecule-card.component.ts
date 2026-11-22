import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import {
  EVIDENCE_LEVEL_LABELS, MATCH_KIND_LABELS, UNCERTAIN_MATCH_KINDS, type PhytochemistryEvidence, type PhytochemistryMetabolite,
} from '../../core/models/insilico.model';
import { MoleculeRendererService } from '../../core/services/molecule-renderer.service';

const WARNING_LABELS: Record<string, string> = {
  stereo_or_protonation_differs: 'Stéréochimie ou protonation différente de la source',
  multiple_fragments: 'Structure en plusieurs fragments (sel, mélange)',
};

/** Fiche moléculaire : structure 2D (RDKit.js, hors ligne), identifiants, famille chimique, niveau de preuve et sources. */
@Component({
  selector: 'app-molecule-card',
  templateUrl: './molecule-card.component.html',
  styleUrl: './molecule-card.component.scss',
})
export class MoleculeCardComponent {
  readonly molecule = input.required<PhytochemistryMetabolite>();
  readonly selectable = input(false);
  readonly selected = input(false);
  readonly toggled = output<boolean>();
  private readonly renderer = inject(MoleculeRendererService);
  readonly image = signal<string | null>(null);
  readonly drawing = signal(true);
  readonly levels = EVIDENCE_LEVEL_LABELS;

  constructor() {
    effect(() => {
      const smiles = this.molecule().smiles;
      untracked(() => {
        this.drawing.set(true);
        void this.renderer.image(smiles).then((url) => { this.image.set(url); this.drawing.set(false); });
      });
    });
  }

  mass(value: number | null): string {
    return value === null ? 'masse non renseignée' : `${value.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} Da`;
  }
  classification(item: PhytochemistryMetabolite): string {
    return [item.npPathway, item.npSuperclass, item.npClass].filter(Boolean).join(' › ') || item.classyfireClass || 'Famille chimique non classée';
  }
  matchLabel(kind: string): string { return MATCH_KIND_LABELS[kind] ?? kind; }
  uncertain(evidence: PhytochemistryEvidence): boolean { return UNCERTAIN_MATCH_KINDS.has(evidence.matchKind); }
  warning(code: string): string { return WARNING_LABELS[code] ?? code; }
  doiUrl(doi: string): string { return `https://doi.org/${encodeURI(doi)}`; }
  wikidataUrl(id: string): string { return `https://www.wikidata.org/wiki/${encodeURIComponent(id)}`; }
  details(evidence: PhytochemistryEvidence): string {
    return [evidence.plantPart && `partie : ${evidence.plantPart}`, evidence.extractType && `extrait : ${evidence.extractType}`,
      evidence.method && `méthode : ${evidence.method}`].filter(Boolean).join(' · ');
  }
}
