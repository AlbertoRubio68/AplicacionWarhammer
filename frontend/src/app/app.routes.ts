import { Routes } from '@angular/router';
import { Collection } from './features/collection/collection';
import { Miniature } from './features/miniature/miniature';

export const routes: Routes = [
  { path: '', component: Collection },
  { path: 'miniatura/:id', component: Miniature },
  { path: '**', redirectTo: '' },
];
