import { Component, input } from '@angular/core';

@Component({ selector: 'app-field-label', template: '<label><span>{{ label() }}</span><ng-content /></label>', styles: ['label{display:grid;gap:7px;margin:15px 0}span{font-size:.86rem;font-weight:700;color:#263b30}'] })
export class FieldLabelComponent { readonly label = input.required<string>(); }
