const blue = {brand:'Taller',name:'Azul río',code:'A1',color:'#245282'};
const ivory = {brand:'Taller',name:'Marfil',color:'#ebd9ab'};
const black = {brand:'Taller',name:'Humo',code:'N1',color:'#333333'};
function zone(name,detail,base) {
  return {name,detail,blend:'Suaviza la transición con veladuras del tono base.', steps:[
    {phase:'Sombras',parts:detail?[{...base,drops:2},{...black,drops:1}]:[black],dilution:'Una gota de agua',how:'Insiste en los huecos.'},
    {phase:'Base',parts:[base],dilution:'Dos gotas de agua',how:'Cubre los planos en capas finas.'},
    {phase:'Luces',parts:[{...base,drops:1},{...ivory,drops:1}],dilution:'Una gota de agua',how:'Perfila los bordes superiores.'}
  ]};
}
export function guide(id,unit) {
  return {count:unit?5:1, exceptions:unit?['Excepción: capitana con escudo marfil.']:[],
    light:'Luz alta desde la izquierda.',order:'Trabaja las capas antes de montar los escudos.',
    zones:[zone('Capas',id+'-detail',blue),zone('Escudos',null,ivory)]};
}
