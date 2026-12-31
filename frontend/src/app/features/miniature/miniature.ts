import { Component, ElementRef, afterRenderEffect, computed, effect, inject, input, linkedSignal, untracked, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PhotoAlbum } from './album';
import { CodexStore } from '../../core/codex.store';
import { ESTADO_LABEL } from '../../core/codex.model';

@Component({
  selector:'app-miniature',imports:[RouterLink,PhotoAlbum],styleUrl:'./miniature.scss',templateUrl:'./miniature.html',
})
export class Miniature {
  readonly store=inject(CodexStore);
  readonly id=input.required<string>();
  readonly miniature=computed(()=>this.store.miniatures().find(m=>m.id===this.id()));
  readonly labels=ESTADO_LABEL;
  readonly zones=computed(()=>{
    const m=this.miniature();
    if(!m) return [];
    return m.guide.zones.map(({name,steps},index)=>{
      const count=steps.filter((_,i)=>m.marks[`${index}-${i}`]).length;
      const complete=count>0 && count===steps.length;
      const progress=`${count}/${steps.length}`;
      return {index, key:`${m.id}:${index}`, name, complete, progress,
        label:`${name}, ${complete?'completa':'pendiente'}, ${progress}`};
    }).sort((a,b)=>Number(a.complete)-Number(b.complete));
  });

  // La selección pertenece a la ficha, no a la posición ni a una respuesta de red.
  readonly index=linkedSignal({
    source:()=>({id:this.id(),zones:this.zones()}),
    computation:({id,zones},previous):number=>{
      if(previous?.source.id===id && zones[previous.value]) return previous.value;
      try {
        const saved=sessionStorage.getItem('codex:zone:'+id);
        if(saved && /^\d+$/.test(saved) && zones[Number(saved)]) return Number(saved);
      } catch { /* La sesión puede estar bloqueada. */ }
      return zones[0]?.index ?? -1;
    },
  });
  readonly position=computed(()=>this.zones().findIndex(z=>z.index===this.index()));
  readonly zone=computed(()=>this.miniature()?.guide.zones[this.index()]);
  readonly buttons=viewChildren<ElementRef<HTMLButtonElement>>('choice');
  readonly pendingMark=linkedSignal<{key:string;checked:boolean}|null>(()=>{this.id();return null;});
  readonly announcement=linkedSignal(()=>{this.id();return '';});

  constructor(){
    // Al mover un nodo con insertBefore, el navegador puede soltar el foco.
    let before:HTMLButtonElement|undefined;
    effect(()=>{
      this.zones();
      before=untracked(this.buttons).find(b=>b.nativeElement===document.activeElement)?.nativeElement;
    });
    afterRenderEffect(()=>{
      this.zones();
      const buttons=this.buttons();
      if(before?.isConnected && document.activeElement===document.body) before.focus({preventScroll:true});
      before=undefined;
      const selected=buttons[this.position()]?.nativeElement;
      if(!selected) return;
      try { sessionStorage.setItem('codex:zone:'+this.id(),String(this.index())); } catch { /* Solo memoria. */ }
      this.reveal(buttons.find(b=>b.nativeElement===document.activeElement)?.nativeElement ?? selected);
    });
  }
  onArrowBlur(button:HTMLButtonElement){
    // El blur por disabled puede llegar después del render. No robar un foco nuevo.
    if(!button.disabled) return;
    queueMicrotask(()=>{
      if(button.isConnected && button.disabled && document.activeElement===document.body){
        this.buttons()[this.position()]?.nativeElement.focus({preventScroll:true});
      }
    });
  }
  reveal(button:HTMLButtonElement){
    const track=button.parentElement!;
    const {left,right}=button.getBoundingClientRect();
    const bounds=track.getBoundingClientRect();
    track.scrollLeft+=Math.min(0,left-bounds.left-6)+Math.max(0,right-bounds.right+6);
  }
  moveFocus(event:KeyboardEvent,i:number){
    const buttons=this.buttons();
    const next=new Map([['ArrowLeft',i-1],['ArrowRight',i+1],['Home',0],['End',buttons.length-1]]).get(event.key);
    if(next===undefined) return;
    event.preventDefault();
    buttons[next]?.nativeElement.focus({preventScroll:true});
  }
  select(position:number){
    const target=this.zones()[position];
    if(target) this.index.set(target.index);
  }
  async mark(checked:boolean,key:string){
    if(this.store.busy()) return;
    const id=this.id(), index=this.index();
    this.pendingMark.set({key,checked});
    await this.store.change(id,`mark/${key}-${checked?1:0}`);
    if(id!==this.id()) return;
    this.pendingMark.set(null);
    const confirmed=this.zones().find(z=>z.index===index);
    this.announcement.set(!this.store.error() && confirmed ? confirmed.label : '');
  }
}