import { Injectable } from '@angular/core';
import type { Miniature } from './codex.model';

@Injectable({ providedIn:'root' })
export class CodexService {
  private async request(path:string, method='GET', body?:Blob) {
    const response=await fetch('/api/miniatures'+path, {
      method,body,credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{'ngsw-bypass':'true','X-Codex':'1'},
    });
    if (!response.ok) throw Error('Solicitud rechazada');
    return response;
  }
  async list():Promise<Miniature[]> {return (await this.request('')).json();}
  async change(id:string, path:string, method='PATCH', body?:Blob) {
    await this.request(`/${encodeURIComponent(id)}/${path}`,method,body);
  }
}
