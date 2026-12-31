import { Injectable, computed, inject, signal } from '@angular/core';
import { CodexService } from './codex.service';
import type { Estado, Miniature } from './codex.model';

export type Filtro = 'todas' | Estado;
@Injectable({providedIn:'root'})
export class CodexStore {
  readonly api=inject(CodexService);
  readonly miniatures=signal<Miniature[]>([]);
  readonly busy=signal(false);
  readonly error=signal(false);
  readonly markOwner=signal<string|null>(null);
  readonly filter=signal<Filtro>('todas');
  readonly filtered=computed(()=>this.miniatures().filter(m=>this.filter()==='todas'||m.status===this.filter()));
  setFilter(f:Filtro){this.filter.set(f);}
  constructor(){void this.refresh();}
  async refresh(write?:()=>Promise<void>){
    if(this.busy()) return;
    this.busy.set(true);
    this.markOwner.set(null);
    this.error.set(false);
    try { await write?.(); } catch {this.error.set(true);}
    try { this.miniatures.set(await this.api.list()); } catch {this.error.set(true);}
    finally {this.busy.set(false);}
  }
  change(id:string,path:string,method='PATCH'){
    return this.refresh(()=>{
      if(path.startsWith('mark/')) this.markOwner.set(id);
      return this.api.change(id,path,method);
    });
  }
}
