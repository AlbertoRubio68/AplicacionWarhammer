export type Estado = 'en_curso' | 'terminado';
export const ESTADO_LABEL = {en_curso:'En proceso',terminado:'Terminada'};
export type Album = 'progress'|'final';
export interface Photo {id:string;album:Album|'reference'|'detail';added:number}
export interface Paint {id?:string;brand:string;name:string;range?:string;code?:string;color?:string;drops?:number}
export interface Zone {
  name:string; detail?:string; blend:string; match?:string;
  steps:{phase:string;parts:Paint[];dilution:string;how:string}[];
}
export interface Miniature {
  id:string; name:string; game:string; status:Estado; color:string; created_at:number;
  cover?:string; manual?:string; reference?:string; photos:Photo[]; marks:Record<string,number>;
  guide:{count:number; exceptions:string[]; light:string; order:string; zones:Zone[]};
}
