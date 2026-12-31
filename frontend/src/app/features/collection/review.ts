import {Component,inject,signal} from '@angular/core';
import type {Miniature} from '../../core/codex.model';
import {CodexStore} from '../../core/codex.store';

type Payload=Pick<Miniature,'name'|'game'|'guide'> & {
  format:string;operation:string;revision:string;frames:{id:string;base64:string}[];
};
interface Envelope {payload:Payload;issued:number;signature:string}
interface Manifest {operation:string;revision:string;issued:number;signature:string}
interface Preview {
  payload:Payload;manifest:Manifest;ticket:string;approved:boolean;images:Map<string,string>;
}
async function post(data:unknown){
  const response=await fetch('/api/review',{
    method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'ngsw-bypass':'true','X-Codex':'1','Content-Type':'application/json'},
    body:JSON.stringify(data),
  });
  if(!response.ok) throw Error();
  return response.json();
}

@Component({selector:'app-review',templateUrl:'./review.html',styles:`
  :host{display:block;margin-bottom:1rem;overflow-wrap:anywhere}
  section{padding:1rem;background:white;border:1px solid var(--codex-line);border-radius:8px;line-height:1.55;white-space:pre-wrap}
  img{display:block;width:100%;max-height:70vh;object-fit:contain;background:var(--codex-paper)}
  button{font:inherit;min-height:44px;padding:.6rem 1rem;margin:4px 8px 4px 0;border-radius:6px;border:1px solid var(--codex-sea);background:white;color:var(--codex-sea);cursor:pointer}
  button.primary{background:var(--codex-sea);color:white}button:disabled{opacity:.6}
  [role=alert]{color:var(--codex-wine)}
`})
export class Review {
  readonly store=inject(CodexStore);
  readonly preview=signal<Preview|null>(null);
  readonly busy=signal(false);
  readonly error=signal('');
  readonly notice=signal('');
  async open(input?:HTMLInputElement){
    const file=input?.files?.[0];
    if(input) input.value='';
    if((input&&!file)||this.busy()||this.preview()) return;
    this.busy.set(true);this.error.set('');this.notice.set('');
    try {
      let source:Blob;
      if(file) source=file;
      else {
        const response=await fetch('/api/inbox',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'ngsw-bypass':'true'}});
        if(response.status===204){this.notice.set('No hay propuestas pendientes.');return;}
        if(!response.ok) throw Error();
        source=await response.blob();
      }
      if(source.size>5*1024*1024) throw Error();
      const raw=await source.text();
      const {payload,issued,signature}:Envelope=JSON.parse(raw);
      const {revision,...body}=payload;
      const operation=body.operation;
      if(raw!==JSON.stringify({payload,issued,signature}) || body.format!=='wh-pintor/1' ||
        typeof operation!=='string'|| !/^[a-f0-9-]{36}$/.test(operation)||!Number.isSafeInteger(issued)||
        typeof signature!=='string'|| !/^[A-Za-z0-9+/]{86}==$/.test(signature)) throw Error();
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body)));
      if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==revision) throw Error();
      const manifest={operation,revision,issued,signature};
      const {ticket,state}=await post({action:'preview',manifest});
      if(!ticket||!['pending','approve'].includes(state)) throw Error();
      const images=new Map<string,string>();
      for(const frame of payload.frames){
        const img=new Image();img.src='data:image/webp;base64,'+frame.base64;
        await img.decode();images.set(frame.id,img.src);
      }
      this.preview.set({payload,manifest,ticket,approved:state==='approve',images});
    } catch {this.error.set('No se pudo verificar la propuesta. Comprueba la sesión y la firma de la última entrega (hasta 5 MiB, válida 24 h).');}
    finally {this.busy.set(false);}
  }
  async decide(view:Preview,action:'approve'|'reject'){
    if(this.busy()||this.store.busy()||this.preview()!==view) return;
    this.busy.set(true);this.error.set('');
    const {manifest,ticket,payload}=view;
    try {
      const result=await post({action,manifest,ticket,...(action==='approve'?{payload}:{})});
      if(result.state!==action) throw Error();
      this.preview.set(null);
      if(action==='approve'){
        this.store.setFilter('todas');await this.store.refresh();
        this.notice.set('Ficha guardada en Mi Códice.');
      } else this.notice.set('Propuesta rechazada.');
    } catch {
      this.preview.set(null);
      this.error.set('No se pudo confirmar la decisión. Consulta Mi Códice y vuelve a abrir la última propuesta para reintentar.');
      await this.store.refresh();
    } finally {this.busy.set(false);}
  }
}
