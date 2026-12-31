import { TestBed } from '@angular/core/testing';
import { CodexService } from './core/codex.service';
import { CodexStore } from './core/codex.store';
import { MINIATURES } from './core/codex.data';

describe('CodexStore',()=>{
  let store:CodexStore;
  beforeEach(async()=>{
    let rows=structuredClone(MINIATURES);
    TestBed.configureTestingModule({providers:[{provide:CodexService,useValue:{
      list:async()=>structuredClone(rows),
      change:async(id:string,path:string)=>{if(path==='status/terminado') rows.find(m=>m.id===id)!.status='terminado';}
    }}]});
    store=TestBed.inject(CodexStore);
    expect(store.filtered()).toEqual([]);
    await new Promise(resolve=>setTimeout(resolve,0));
  });
  it('conserva el orden recibido',()=>expect(store.filtered()).toEqual(MINIATURES));
  it('filtra por estado',()=>{
    store.setFilter('terminado');
    expect(store.filtered()).toEqual(MINIATURES.filter(m=>m.status==='terminado'));
  });
  it('reconsulta después de escribir',async()=>{
    const id=MINIATURES.find(m=>m.status==='en_curso')!.id;
    await store.change(id,'status/terminado');
    expect(store.miniatures().find(m=>m.id===id)?.status).toBe('terminado');
  });
});
