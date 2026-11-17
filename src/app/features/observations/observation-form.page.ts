import { DecimalPipe } from '@angular/common';
import { Component, inject, type OnDestroy, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonModal, IonSelect, IonSelectOption, IonSpinner, IonTextarea, IonTitle, IonToolbar, ToastController } from '@ionic/angular';
import {
  BODY_SYSTEM_OPTIONS, CONCOMITANT_STATUS_OPTIONS, CONCOMITANT_TYPE_OPTIONS, CONSEQUENCE_OPTIONS, CONTINUATION_OPTIONS, DOSE_STATUS_OPTIONS,
  EVOLUTION_OPTIONS, MAX_ADVERSE_EVENTS, MAX_CONCOMITANT_PRODUCTS, PLANT_ORIGIN_OPTIONS, PLANT_PART_OPTIONS, PREPARATION_OPTIONS,
  RECHALLENGE_OPTIONS, ROUTE_OPTIONS, SEVERITY_OPTIONS, allowedValue, allowedValues,
} from '../../core/models/field-vocabulary';
import type { AdverseEvent, BotanicalObservation, EthnobotanicalUse, ObservationInput, PhotoType } from '../../core/models/observation.model';
import { ObservationGeolocationService } from '../../core/services/geolocation.service';
import { PhotoStorageService } from '../../core/services/photo-storage.service';
import { SurveyStoreService } from '../../core/services/survey-store.service';
import { ChoiceChipsComponent } from '../../shared/components/choice-chips/choice-chips.component';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

export const OBSERVATION_STEPS = ['Identification', 'Description', 'Usages', 'Manifestations', 'Photos', 'Localisation', 'Sources'] as const;
const STEP = { identification: 0, description: 1, uses: 2, adverseEvents: 3, photos: 4, location: 5, sources: 6 } as const;

@Component({ selector: 'app-observation-form', templateUrl: './observation-form.page.html', styleUrl: './observation-form.page.scss', imports: [ReactiveFormsModule, DecimalPipe, FieldLabelComponent, ChoiceChipsComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonInput, IonTextarea, IonItem, IonLabel, IonSelect, IonSelectOption, IonButton, IonSpinner, IonModal] })
export class ObservationFormPage implements OnDestroy {
  private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly store = inject(SurveyStoreService); private readonly geo = inject(ObservationGeolocationService); private readonly photos = inject(PhotoStorageService); private readonly toast = inject(ToastController); private readonly alerts = inject(AlertController);
  readonly steps = OBSERVATION_STEPS; readonly STEP = STEP;
  readonly options = { plantParts: PLANT_PART_OPTIONS, preparations: PREPARATION_OPTIONS, routes: ROUTE_OPTIONS, doseStatuses: DOSE_STATUS_OPTIONS, origins: PLANT_ORIGIN_OPTIONS,
    bodySystems: BODY_SYSTEM_OPTIONS, evolutions: EVOLUTION_OPTIONS, continuations: CONTINUATION_OPTIONS, rechallenges: RECHALLENGE_OPTIONS, severities: SEVERITY_OPTIONS,
    consequences: CONSEQUENCE_OPTIONS, concomitantStatuses: CONCOMITANT_STATUS_OPTIONS, concomitantTypes: CONCOMITANT_TYPE_OPTIONS } as const;
  readonly maxAdverseEvents = MAX_ADVERSE_EVENTS; readonly maxConcomitantProducts = MAX_CONCOMITANT_PRODUCTS;
  readonly step = signal(0); readonly saving = signal(false); readonly loading = signal(false); readonly locationError = signal(''); readonly photoError = signal(''); readonly previews = signal<Record<string, string>>({});
  readonly photoType = signal<PhotoType>('whole-plant');
  readonly selectedPhotoId = signal<string | undefined>(undefined);
  surveyId = ''; existing?: BotanicalObservation;
  readonly form = new FormGroup({
    localName: text(true, 160), localNameLanguage: text(false, 80), presumedScientificName: text(false, 180), botanicalFamily: text(false, 140), otherLocalNames: text(false, 600), identificationCertainty: text(false, 20, 'unknown'), identificationStatus: text(false, 20, 'unknown'), identificationNotes: text(false, 1500),
    plantOrigins: list(),
    lifeForm: text(false, 20, 'unknown'), generalDescription: text(false, 2000), leavesDescription: text(false, 1500), flowersDescription: text(false, 1500), fruitsDescription: text(false, 1500), barkOrStemDescription: text(false, 1500), rootsDescription: text(false, 1500), observedHabitat: text(false, 1000), plantCondition: text(false, 500), additionalNotes: text(false, 2500),
    latitude: new FormControl<number | null>(null, [Validators.min(-90), Validators.max(90)]), longitude: new FormControl<number | null>(null, [Validators.min(-180), Validators.max(180)]), accuracy: new FormControl<number | null>(null, [Validators.min(0)]), altitude: new FormControl<number | null>(null), locationNotes: text(false, 500),
    uses: new FormArray<FormGroup>([]), adverseEvents: new FormArray<FormGroup>([]), sources: new FormArray<FormGroup>([]),
  });
  get uses(): FormArray<FormGroup> { return this.form.controls.uses; } get sources(): FormArray<FormGroup> { return this.form.controls.sources; }
  get adverseEvents(): FormArray<FormGroup> { return this.form.controls.adverseEvents; }
  products(eventIndex: number): FormArray<FormGroup> { return this.adverseEvents.at(eventIndex).get('concomitantProducts') as FormArray<FormGroup>; }
  ngOnDestroy():void{for(const url of Object.values(this.previews()))if(url.startsWith('blob:'))URL.revokeObjectURL(url);}
  async ionViewWillEnter(): Promise<void> { this.surveyId = this.route.snapshot.paramMap.get('surveyId') ?? ''; const id = this.route.snapshot.paramMap.get('observationId'); if (!id) { if (!this.sources.length) this.addSource(); return; } this.loading.set(true); try { this.existing = await this.store.findObservation(id); if (!this.existing || this.existing.surveyId !== this.surveyId) throw new Error(); this.patch(this.existing); await this.loadPreviews(); } finally { this.loading.set(false); } }

  addUse(): void {
    this.uses.push(new FormGroup({ id: text(false, 64, crypto.randomUUID()), category: text(false,120), reportedIndication:text(false,500), plantPart:text(false,120), reportedPreparation:text(false,800), reportedAdministration:text(false,500), reportedFrequency:text(false,200), reportedPrecautions:text(false,600), notes:text(false,800),
      plantParts: list(), preparationMethods: list(), administrationRoutes: list(), plantQuantity: text(false, 200), preparedQuantity: text(false, 200), administeredQuantity: text(false, 200), useDuration: text(false, 200), doseStatus: text(false, 16, 'not-asked') }));
  }
  removeUse(index:number):void{
    const removedId = String(this.uses.at(index).get('id')?.value ?? '');
    this.uses.removeAt(index);
    // Une manifestation ne peut pas pointer vers un usage retiré.
    for (const event of this.adverseEvents.controls) if (event.get('relatedUseId')?.value === removedId) event.get('relatedUseId')?.setValue('');
  }
  useLabel(index: number): string { const value = this.uses.at(index).getRawValue() as Record<string, string>; return [value['reportedIndication'], value['category']].map((item) => item?.trim()).filter(Boolean).join(' · ') || `Usage ${index + 1}`; }

  addAdverseEvent(): void {
    if (this.adverseEvents.length >= MAX_ADVERSE_EVENTS) return;
    this.adverseEvents.push(new FormGroup({
      id: text(false, 64, crypto.randomUUID()), relatedUseId: text(false, 64), reportedTerm: text(true, 500), bodySystem: text(false, 32, 'unclassified'),
      onsetPeriod: text(false, 200), onsetDelay: text(false, 200), duration: text(false, 200), perceivedIntensity: text(false, 200),
      evolution: text(false, 16, 'unknown'), plantContinuation: text(false, 16, 'unknown'), rechallenge: text(false, 16, 'unknown'), severity: text(false, 16, 'unknown'),
      consequences: list(), consequenceNotes: text(false, 1000), concomitantStatus: text(false, 16, 'unknown'), concomitantProducts: new FormArray<FormGroup>([]),
      otherFactors: text(false, 2000), notes: text(false, 2000),
    }));
  }
  async removeAdverseEvent(index: number): Promise<void> {
    const alert = await this.alerts.create({ header: 'Retirer cette manifestation ?', message: 'Le terme rapporté et ses circonstances seront retirés de la fiche à l’enregistrement.', buttons: [{ text: 'Annuler', role: 'cancel' }, { text: 'Retirer', role: 'confirm' }] });
    await alert.present(); if ((await alert.onDidDismiss()).role !== 'confirm') return;
    this.adverseEvents.removeAt(index);
  }
  addProduct(eventIndex: number): void {
    const products = this.products(eventIndex); if (products.length >= MAX_CONCOMITANT_PRODUCTS) return;
    products.push(new FormGroup({ id: text(false, 64, crypto.randomUUID()), type: text(false, 24, 'medication'), name: text(true, 200), notes: text(false, 500) }));
    this.adverseEvents.at(eventIndex).get('concomitantStatus')?.setValue('reported');
  }
  removeProduct(eventIndex: number, productIndex: number): void { this.products(eventIndex).removeAt(productIndex); }
  concomitantReported(eventIndex: number): boolean { return this.adverseEvents.at(eventIndex).get('concomitantStatus')?.value === 'reported'; }

  removeSource(index:number):void{if(this.sources.length>1)this.sources.removeAt(index);}
  addSource():void{this.sources.push(new FormGroup({ type:text(true,30,'direct-observation'), respondentAlias:text(false,120), collectedAt:text(true,40,new Date().toISOString().slice(0,16)), consent:text(true,30,'not-applicable'), provenanceNotes:text(false,800) }));}
  async captureLocation():Promise<void>{this.locationError.set('');try{const location=await this.geo.capture(this.existing?.id??'pending');this.form.patchValue({latitude:location.latitude,longitude:location.longitude,accuracy:location.accuracy??null,altitude:location.altitude??null});}catch(error){this.locationError.set(error instanceof Error?error.message:'Localisation indisponible.');}}

  async save():Promise<void>{
    if(this.saving())return;
    if(this.form.invalid){this.form.markAllAsTouched();this.step.set(this.firstInvalidStep());const notice=await this.toast.create({message:'Un champ obligatoire est incomplet dans cette section.',duration:2200,color:'warning'});await notice.present();return;}
    this.saving.set(true);
    try{const saved=await this.store.saveObservation(this.toInput(),this.existing);this.existing=saved;const notice=await this.toast.create({message:'Observation enregistrée hors ligne.',duration:1800,color:'primary'});await notice.present();await this.router.navigate(['/surveys',this.surveyId,'observations',saved.id,'edit'],{replaceUrl:true});}
    catch{const notice=await this.toast.create({message:'Enregistrement impossible.',duration:2500,color:'danger'});await notice.present();}
    finally{this.saving.set(false);}
  }
  async addPhoto(source:'camera'|'gallery',type:PhotoType):Promise<void>{if(!this.existing){this.photoError.set('Enregistrez d’abord l’observation.');return;}this.photoError.set('');try{source==='camera'?await this.photos.takePhoto(this.existing.id,type):await this.photos.choosePhoto(this.existing.id,type);const notice=await this.toast.create({message:'Photographie ajoutée. Retour à l’accueil.',duration:1500,color:'primary'});await notice.present();await this.router.navigateByUrl('/dashboard',{replaceUrl:true});}catch(error){this.photoError.set(error instanceof Error?error.message:'Photographie impossible.');}}
  async removePhoto(id:string):Promise<void>{const photo=this.existing?.photos.find(item=>item.id===id);if(!photo)return;const alert=await this.alerts.create({header:'Supprimer cette photographie ?',message:'Cette action retire le fichier local et ses métadonnées.',buttons:[{text:'Annuler',role:'cancel'},{text:'Supprimer',role:'confirm'}]});await alert.present();if((await alert.onDidDismiss()).role!=='confirm')return;try{await this.photos.remove(photo);this.existing=await this.store.findObservation(this.existing!.id);await this.loadPreviews();}catch(error){this.photoError.set(error instanceof Error?error.message:'Suppression impossible.');}}

  private firstInvalidStep(): number {
    const controls = this.form.controls;
    if (controls.localName.invalid) return STEP.identification;
    if (controls.uses.invalid) return STEP.uses;
    if (controls.adverseEvents.invalid) return STEP.adverseEvents;
    if (controls.latitude.invalid || controls.longitude.invalid || controls.accuracy.invalid) return STEP.location;
    if (controls.sources.invalid) return STEP.sources;
    return this.step();
  }

  private toInput():ObservationInput{
    const value=this.form.getRawValue();let location; if(value.latitude!==null&&value.longitude!==null) location=this.geo.manual(this.existing?.id??'pending',value.latitude,value.longitude,value.locationNotes,value.accuracy??undefined,value.altitude??undefined);
    return {surveyId:this.surveyId,localName:value.localName.trim(),localNameLanguage:value.localNameLanguage.trim(),presumedScientificName:value.presumedScientificName.trim(),botanicalFamily:value.botanicalFamily.trim(),otherLocalNames:value.otherLocalNames.split(/[,\n]/).map(v=>v.trim()).filter(Boolean),identificationCertainty:value.identificationCertainty as ObservationInput['identificationCertainty'],identificationStatus:value.identificationStatus as ObservationInput['identificationStatus'],identificationNotes:value.identificationNotes.trim(),lifeForm:value.lifeForm as ObservationInput['lifeForm'],generalDescription:value.generalDescription.trim(),leavesDescription:value.leavesDescription.trim(),flowersDescription:value.flowersDescription.trim(),fruitsDescription:value.fruitsDescription.trim(),barkOrStemDescription:value.barkOrStemDescription.trim(),rootsDescription:value.rootsDescription.trim(),observedHabitat:value.observedHabitat.trim(),plantCondition:value.plantCondition.trim(),additionalNotes:value.additionalNotes.trim(),location,
      plantOrigins: allowedValues(PLANT_ORIGIN_OPTIONS, value.plantOrigins),
      uses: value.uses.map((use) => useInput(use)),
      // Le terme du répondant est conservé tel quel; seuls les espaces de bord sont retirés.
      adverseEvents: value.adverseEvents.map((event) => adverseEventInput(event)),
      sources:value.sources.map(source=>({type:source['type'] as ObservationInput['sources'][number]['type'],respondentAlias:String(source['respondentAlias']).trim(),collectedAt:new Date(String(source['collectedAt'])).toISOString(),consent:source['consent'] as ObservationInput['sources'][number]['consent'],provenanceNotes:String(source['provenanceNotes']).trim()}))};
  }
  private patch(item:BotanicalObservation):void{
    this.form.patchValue({...item,otherLocalNames:item.otherLocalNames.join('\n'),latitude:item.location?.latitude??null,longitude:item.location?.longitude??null,accuracy:item.location?.accuracy??null,altitude:item.location?.altitude??null,locationNotes:item.location?.notes??''});
    this.form.controls.plantOrigins.setValue([...item.plantOrigins]);
    this.uses.clear();item.uses.forEach(use=>{this.addUse();this.uses.at(this.uses.length-1).patchValue(use);});
    this.adverseEvents.clear();item.adverseEvents.forEach((event, index)=>{this.addAdverseEvent();const group=this.adverseEvents.at(index);group.patchValue({...event,relatedUseId:event.relatedUseId??'',concomitantProducts:[]});for(const product of event.concomitantProducts){this.addProduct(index);this.products(index).at(this.products(index).length-1).patchValue(product);}group.get('concomitantStatus')?.setValue(event.concomitantStatus);});
    this.sources.clear();item.sources.forEach(source=>{this.addSource();this.sources.at(this.sources.length-1).patchValue({...source,collectedAt:source.collectedAt.slice(0,16)});});if(!this.sources.length)this.addSource();
  }
  private async loadPreviews():Promise<void>{for(const url of Object.values(this.previews()))if(url.startsWith('blob:'))URL.revokeObjectURL(url);const entries=await Promise.all((this.existing?.photos??[]).map(async photo=>[photo.id,await this.photos.preview(photo)] as const));this.previews.set(Object.fromEntries(entries));}
}

function useInput(use: Record<string, unknown>): ObservationInput['uses'][number] {
  const str = (key: string) => String(use[key] ?? '').trim();
  return { id: str('id') || undefined, category: str('category'), reportedIndication: str('reportedIndication'), plantPart: str('plantPart'), reportedPreparation: str('reportedPreparation'),
    reportedAdministration: str('reportedAdministration'), reportedFrequency: str('reportedFrequency'), reportedPrecautions: str('reportedPrecautions'), notes: str('notes'),
    plantParts: allowedValues(PLANT_PART_OPTIONS, use['plantParts']), preparationMethods: allowedValues(PREPARATION_OPTIONS, use['preparationMethods']),
    administrationRoutes: allowedValues(ROUTE_OPTIONS, use['administrationRoutes']), plantQuantity: str('plantQuantity'), preparedQuantity: str('preparedQuantity'),
    administeredQuantity: str('administeredQuantity'), useDuration: str('useDuration'), doseStatus: allowedValue(DOSE_STATUS_OPTIONS, use['doseStatus'], 'not-asked') } satisfies Omit<EthnobotanicalUse, 'id' | 'observationId'> & { id?: string };
}

function adverseEventInput(event: Record<string, unknown>): ObservationInput['adverseEvents'][number] {
  const str = (key: string) => String(event[key] ?? '').trim();
  const concomitantStatus = allowedValue(CONCOMITANT_STATUS_OPTIONS, event['concomitantStatus'], 'unknown');
  const products = Array.isArray(event['concomitantProducts']) ? event['concomitantProducts'] as Array<Record<string, unknown>> : [];
  return { id: str('id') || undefined, relatedUseId: str('relatedUseId') || null, reportedTerm: str('reportedTerm'),
    bodySystem: allowedValue(BODY_SYSTEM_OPTIONS, event['bodySystem'], 'unclassified'), onsetPeriod: str('onsetPeriod'), onsetDelay: str('onsetDelay'),
    duration: str('duration'), perceivedIntensity: str('perceivedIntensity'), evolution: allowedValue(EVOLUTION_OPTIONS, event['evolution'], 'unknown'),
    plantContinuation: allowedValue(CONTINUATION_OPTIONS, event['plantContinuation'], 'unknown'), rechallenge: allowedValue(RECHALLENGE_OPTIONS, event['rechallenge'], 'unknown'),
    severity: allowedValue(SEVERITY_OPTIONS, event['severity'], 'unknown'), consequences: allowedValues(CONSEQUENCE_OPTIONS, event['consequences']),
    consequenceNotes: str('consequenceNotes'), concomitantStatus,
    concomitantProducts: concomitantStatus === 'reported' ? products.map((product) => ({ id: String(product['id'] ?? crypto.randomUUID()),
      type: allowedValue(CONCOMITANT_TYPE_OPTIONS, product['type'], 'other'), name: String(product['name'] ?? '').trim(), notes: String(product['notes'] ?? '').trim() })) : [],
    otherFactors: str('otherFactors'), notes: str('notes') } satisfies Omit<AdverseEvent, 'id' | 'observationId'> & { id?: string };
}

function text(required=false,max=500,value=''):FormControl<string>{return new FormControl(value,{nonNullable:true,validators:[...(required?[Validators.required,Validators.pattern(/\S/)]:[]),Validators.maxLength(max)]});}
function list(): FormControl<string[]> { return new FormControl<string[]>([], { nonNullable: true }); }
