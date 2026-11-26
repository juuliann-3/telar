// Almacén local (IndexedDB con Dexie).
// Cambio respecto a replica/schema.ts (anotado en build-log): durante la edición, la tabla
// principal es `paginas`, indexada por id, con el Markdown dentro. La ruta del archivo en el repo
// se CALCULA a partir del árbol (paths.ts). Así renombrar o mover no obliga a reescribir claves.
// `archivos` queda como la instantánea de la última sincronización (ruta → sha) que usará el motor de sync.
import Dexie, { type Table } from 'dexie';

export type ID = string;

export interface Espacio {
  id: ID;
  nombre: string;
  creadoEn: number;
  ajustes: { semanaEmpieza: 1 | 0; plantillaDiariaId?: ID; baseEventosId?: ID };
}

export interface Pagina {
  id: ID;
  espacioId: ID;
  titulo: string;
  tituloNorm: string;
  padreId: ID | null;
  orden: number;
  icono?: string;
  portada?: string;                     // 'degradado-N' o una URL https de imagen
  propiedades: Record<string, unknown>; // frontmatter que no es interno (tags, estado, fecha…)
  cuerpo: string;                       // Markdown sin frontmatter
  esPlantilla: 0 | 1;
  fechaDiaria: string | null;           // 'AAAA-MM-DD'
  favorita: 0 | 1;
  enPapeleraEn: number | null;
  creadoEn: number;
  actualizadoEn: number;
  vistaEn?: number;                     // para "Recientes"
  base?: import('./bases').DefBase;     // si es una base de datos: esquema y vistas
}

export interface Enlace {
  id?: number;
  espacioId: ID;
  origenId: ID;
  destinoNorm: string;   // título normalizado al que apunta
  texto: string;         // texto tal cual dentro de [[ ]]
  ancla?: string;
  alias?: string;
}

export interface Etiqueta {
  id?: number;
  espacioId: ID;
  etiqueta: string;
  paginaId: ID;
}

/** Instantánea de la última sincronización: qué había en el repo y con qué contenido. */
export interface ArchivoSync {
  ruta: string;
  espacioId: ID | '';
  paginaId?: ID;
  sha: string;
  base: string; // texto tal como quedó en el repo (base de la fusión a tres bandas)
}

export interface Ajuste { clave: string; valor: unknown }

export class NotasDB extends Dexie {
  espacios!: Table<Espacio, ID>;
  paginas!: Table<Pagina, ID>;
  enlaces!: Table<Enlace, number>;
  etiquetas!: Table<Etiqueta, number>;
  archivos!: Table<ArchivoSync, string>;
  ajustes!: Table<Ajuste, string>;

  constructor(nombre = 'notas-hibrida') {
    super(nombre);
    this.version(1).stores({
      espacios: 'id, nombre',
      paginas: 'id, espacioId, [espacioId+padreId], [espacioId+tituloNorm], [espacioId+fechaDiaria], [espacioId+favorita], [espacioId+esPlantilla], enPapeleraEn, actualizadoEn, vistaEn',
      enlaces: '++id, espacioId, origenId, [espacioId+destinoNorm]',
      etiquetas: '++id, [espacioId+etiqueta], paginaId, espacioId',
      archivos: 'ruta, espacioId, paginaId',
      ajustes: 'clave',
    });
  }
}

// El nombre se puede cambiar en los tests para simular dos dispositivos.
export const db = new NotasDB((globalThis as { __NOTAS_DB__?: string }).__NOTAS_DB__ ?? 'notas-hibrida');
