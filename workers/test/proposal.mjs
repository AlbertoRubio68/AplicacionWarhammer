import { readFileSync } from 'node:fs';

export function proposal() {
  return {
    light:'Luz alta.', order:'Primero la capa.', exceptions:[],
    zones:[{name:'Capa',focus:[0.5,0.6],blend:'Veladura fina.',
      match:'aproximación', note:'Falta un azul más frío.',
      steps:[{phase:'Base',parts:[{id:'blue'}],how:'Dos pasadas finas.',dilution:'Una gota de agua'},
        {phase:'Luces',parts:[{id:'blue',drops:2},{id:'ivory',drops:1}],how:'Perfila arriba.',dilution:'Una gota de agua'}]}],
  };
}

export function sample() {
  return {
    operation:crypto.randomUUID(), name:'Vigía del lago', game:'Demo', count:1,
    reference:new Uint8Array(readFileSync(new URL('./photo.webp',import.meta.url))),
    inventory:[
      {id:'blue',confirmed:true,brand:'Taller',name:'Azul río',code:'A1',color:'#245282'},
      {id:'ivory',confirmed:true,brand:'Taller',name:'Marfil',color:'#ebd9ab'},
      {id:'gold',confirmed:false,brand:'Taller',name:'Oro',color:'#ffdd00'},
    ],
  };
}