import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonInput, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addOutline, alertCircleOutline, arrowForwardOutline, cloudOfflineOutline, leafOutline, searchOutline } from 'ionicons/icons';
import type { SurveyStatus } from '../../core/models/survey.model';
import { SurveyStoreService } from '../../core/services/survey-store.service';
import { AppHeaderComponent } from '../../shared/components/app-header/app-header.component';
@Component({ selector:'app-survey-list',templateUrl:'./survey-list.page.html',styleUrl:'./survey-list.page.scss',imports:[AppHeaderComponent,IonContent,IonInput,IonIcon,IonButton,IonSpinner,RouterLink,DatePipe] })
export class SurveyListPage{
  readonly store=inject(SurveyStoreService);readonly query=signal('');readonly status=signal<SurveyStatus|'all'>('all');private timer?:ReturnType<typeof setTimeout>;
  constructor(){addIcons({addOutline,alertCircleOutline,arrowForwardOutline,cloudOfflineOutline,leafOutline,searchOutline});}
  async ionViewWillEnter():Promise<void>{await this.refresh();}
  updateQuery(event:CustomEvent):void{this.query.set(String(event.detail.value??''));clearTimeout(this.timer);this.timer=setTimeout(()=>void this.refresh(),200);}
  setStatus(status:SurveyStatus|'all'):void{this.status.set(status);void this.refresh();}
  statusLabel(status:SurveyStatus):string{return ({draft:'Brouillon',completed:'Terminée',archived:'Archivée'} satisfies Record<SurveyStatus,string>)[status];}
  private refresh():Promise<void>{return this.store.refresh({query:this.query(),status:this.status()});}
}
