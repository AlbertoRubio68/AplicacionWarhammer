// Muestras antiguas, solo para pruebas de filtros.
import type { Estado } from './codex.model';
type Miniature = {id:string;status:Estado;[key:string]:unknown};

// Datos ficticios de demostración (coinciden con la maqueta 02 aprobada).
// Ningún dato real ni privado entra en el repositorio.
export const MINIATURES: Miniature[] = [
  {
    id: 'aldara-del-alba',
    name: 'Aldara del Alba',
    game: 'Bretonia',
    status: 'en_curso',
    tone: 'Carmesí',
    color: '#b63541',
    updatedAt: '2026-12-18',
    note: 'Lanza del puerto. La capa roja debe destacar contra el acero frío.',
    unit: false,
  },
  {
    id: 'guardia-del-estuario',
    name: 'Guardia del Estuario',
    game: 'Bretonia',
    status: 'terminado',
    tone: 'Turquesa',
    color: '#198888',
    updatedAt: '2026-12-12',
    note: 'Tres centinelas con escudos del mismo tono y filos gastados.',
    unit: true,
  },
  {
    id: 'el-vigia-de-ceniza',
    name: 'El Vigía de Ceniza',
    game: 'Imperio',
    status: 'terminado',
    tone: 'Ámbar',
    color: '#d48828',
    updatedAt: '2026-12-03',
    note: 'Armadura ennegrecida y tela ámbar bajo el polvo del camino.',
    unit: false,
  },
  {
    id: 'dama-del-brezal',
    name: 'Dama del Brezal',
    game: 'Imperio',
    status: 'en_curso',
    tone: 'Malva',
    color: '#9663ac',
    updatedAt: '2026-11-26',
    note: 'Luz del atardecer en los pliegues de la capa.',
    unit: false,
  },
  {
    id: 'lanzas-del-pinar',
    name: 'Lanzas del Pinar',
    game: 'Elfos silvanos',
    status: 'terminado',
    tone: 'Pino',
    color: '#428363',
    updatedAt: '2026-11-10',
    note: 'Patrulla de tres lanceros. Verdes profundos y remaches de latón.',
    unit: true,
  },
  {
    id: 'custodio-del-hielo',
    name: 'Custodio del Hielo',
    game: 'Elfos silvanos',
    status: 'en_curso',
    tone: 'Azul lago',
    color: '#3877ac',
    updatedAt: '2026-10-21',
    note: 'Azul intenso con reflejos de hielo en la visera.',
    unit: false,
  },
];

// Paleta orientativa por miniatura (mezclas ficticias, sin recetas privadas).
export const PAINTS: string[][] = [
  ['#f6e1af', '#8094a4', '#263344', '#cf923c'],
];
