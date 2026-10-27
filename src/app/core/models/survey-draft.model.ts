/** Shape stored by milestones 1 and 1.5. Kept only for safe migrations. */
export interface LegacySurveyDraft {
  id: string;
  createdAt: string;
  updatedAt: string;
  localPlantName: string;
  locality?: string;
  notes: string;
  status: 'draft';
}
