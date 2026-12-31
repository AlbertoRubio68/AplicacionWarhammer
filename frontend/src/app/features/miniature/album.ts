import {Component,computed,inject,input,signal,viewChild,ElementRef} from '@angular/core';
import {DatePipe} from '@angular/common';
import {CodexStore} from '../../core/codex.store';
import {preparePhoto} from '../../core/photo';
import type {Album,Miniature,Photo} from '../../core/codex.model';

@Component({selector:'app-album',imports:[DatePipe],templateUrl:'./album.html',styleUrl:'./album.scss'})
export class PhotoAlbum {
  readonly store=inject(CodexStore);
  readonly record=input.required<Miniature>();
  readonly albums=[{key:'progress',label:'Progreso'},{key:'final',label:'Resultado final'}] as const;
  readonly dialog=viewChild.required<ElementRef<HTMLDialogElement>>('viewer');
  readonly selected=signal<string>('');
  readonly zoom=signal(false);
  readonly current=computed(()=>this.record().photos.find(p=>p.id===this.selected()));
  readonly failed=signal<{id:string;album:Album;files:File[]}|null>(null);
  private start?:number;
  photos(album:Photo['album']){return this.record().photos.filter(p=>p.album===album);}
  pick(input:HTMLInputElement,album:Album){
    const files=Array.from(input.files??[]);input.value='';
    if(files.length) void this.upload(this.record().id,album,files);
  }
  async upload(id:string,album:Album,files:File[]){
    await this.store.refresh(async()=>{
      this.failed.set(null);
      for(const [index,file] of files.entries()){
        try {await this.store.api.change(id,album,'POST',await preparePhoto(file));}
        catch {this.failed.set({id,album,files:files.slice(index)});throw Error('Foto pendiente');}
      }
    });
  }
  open(id:string){
    this.selected.set(id);this.zoom.set(false);
    this.dialog().nativeElement.showModal();
  }
  move(delta:number){
    const current=this.current();if(!current)return;
    const all=this.photos(current.album);
    const next=all[all.indexOf(current)+delta];
    if(next){this.selected.set(next.id);this.zoom.set(false);}
  }
  touch(e:TouchEvent){this.start=e.touches.length===1?e.touches[0].clientX:undefined;}
  swipe(e:TouchEvent){
    if(this.start===undefined||this.zoom())return;
    const dx=e.changedTouches[0].clientX-this.start;
    if(Math.abs(dx)>50)this.move(dx<0?1:-1);
    this.start=undefined;
  }
  async action(key:string,remove=false){
    if(remove&&!confirm('¿Eliminar esta foto definitivamente?'))return;
    this.dialog().nativeElement.close();
    await this.store.change(this.record().id,remove?'photos/'+key:'cover/'+key,remove?'DELETE':'PATCH');
  }
}
