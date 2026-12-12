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
  /**
   * « Cité par 7 articles » : un décompte de publications, jamais une quantité présente dans la plante (ADR-0033).
   * Le singulier et le zéro sont écrits en toutes lettres pour que la phrase reste lisible.
   */
  citations(item: PhytochemistryMetabolite): string {
    if (!item.articleCount) return item.uncertainArticleCount ? 'Aucun article sous le nom de l’espèce' : 'Aucun article recensé';
    return item.articleCount === 1 ? 'Cité par 1 article' : `Cité par ${item.articleCount} articles`;
  }

  /** Les articles trouvés sous un synonyme douteux comptent à part : le protocole interdit de les confondre. */
  uncertainCitations(item: PhytochemistryMetabolite): string {
    if (!item.uncertainArticleCount) return '';
    return item.uncertainArticleCount === 1
      ? 'dont 1 sous un nom à vérifier' : `dont ${item.uncertainArticleCount} sous un nom à vérifier`;
  }

  /** Ce qui manque encore pour que la liste soit arrêtée. */
  pendingNote(item: PhytochemistryMetabolite): string {
    if (!item.pendingEvidenceCount) return '';
    return item.pendingEvidenceCount === 1
      ? 'et 1 relation encore à examiner' : `et ${item.pendingEvidenceCount} relations encore à examiner`;
  }

  /** État du lien de la référence. Une panne de doi.org laisse « lien non vérifié », jamais « introuvable ». */
  linkState(evidence: PhytochemistryEvidence): string {
    if (evidence.referenceCheckResult === 'not_found') return 'lien introuvable sur doi.org';
    if (evidence.referenceCheckResult === 'resolved') {
      const date = evidence.referenceCheckedAt
        ? new Date(evidence.referenceCheckedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      return date ? `lien vérifié le ${date}` : 'lien vérifié';
    }
    return evidence.doi ? 'lien non vérifié' : '';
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
