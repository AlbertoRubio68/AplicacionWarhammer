import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatChipsModule } from '@angular/material/chips';
import { CodexStore, Filtro } from '../../core/codex.store';
import { ESTADO_LABEL } from '../../core/codex.model';
import { Review } from './review';

@Component({
  selector: 'app-collection',
  imports: [RouterLink, MatCardModule, MatButtonToggleModule, MatChipsModule, Review],
  styleUrl: './collection.scss',
  templateUrl: './collection.html',
})
export class Collection {
  protected readonly store = inject(CodexStore);
  protected readonly filtros: { value: Filtro; label: string }[] = [
    { value: 'todas', label: 'Todas' },
    { value: 'en_curso', label: 'En proceso' },
    { value: 'terminado', label: 'Terminadas' },
  ];

  protected estadoLabel(status: string): string {
    return ESTADO_LABEL[status as keyof typeof ESTADO_LABEL];
  }

}
