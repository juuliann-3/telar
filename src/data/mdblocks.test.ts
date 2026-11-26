import { describe, expect, it } from 'vitest';
import { bloquesMd, mdBloques } from './mdblocks';
import { extraerEnlaces, extraerEtiquetas, renombrarEnlaces, nombreArchivo } from './text';
import { escribirMd, leerMd } from './frontmatter';

const ida = (md: string) => bloquesMd(mdBloques(md));

// Documentos que deben quedar EXACTAMENTE igual tras md → bloques → md
const exactos: Record<string, string> = {
  parrafo: 'Hola mundo',
  estilos: 'Texto **negrita**, *cursiva*, ~~tachado~~, `código` y <u>subrayado</u>.',
  color: 'Un <span data-color="red">aviso</span> en rojo.',
  enlaces: 'Ver [web](https://ejemplo.dev/a) y [[Ideas sueltas]], [[Ideas#Pendiente]], [[Ideas|alias]].',
  encabezados: '# Uno\n\n## Dos\n\n### Tres',
  lista: '- uno\n- dos\n  - anidado\n- tres',
  numerada: '1. uno\n2. dos\n3. tres',
  tareas: '- [ ] pendiente\n- [x] hecha',
  cita: '> Una cita\n> de dos líneas',
  aviso: '> [!tip]\n> Consejo importante',
  codigo: '```ts\nconst a = 1;\n\n// [[no es enlace]]\n```',
  divisor: 'antes\n\n---\n\ndespués',
  imagen: '![gato](_adjuntos/gato.png)',
  desplegable: '<details>\n<summary>Ver más</summary>\n\nContenido oculto\n\n</details>',
  vacios: 'a\n\n\nb',
  escapes: 'Precio 3 \\* 4 \\_x\\_ y \\[\\[literal\\]\\]',
  tabla: '| a | b |\n| - | - |\n| 1 | 2 |',
  mezcla: '# Proyecto\n\nIntro con #etiqueta y [[Otra]].\n\n- [ ] tarea **importante**\n- [x] hecha\n\n> [!note]\n> Recuerda\n\n1. paso\n2. paso',
};

describe('md → bloques → md', () => {
  for (const [k, md] of Object.entries(exactos)) {
    it(`exacto: ${k}`, () => expect(ida(md)).toBe(md));
  }

  const normalizables = [
    '* lista con asteriscos\n* otra',
    '__negrita__ y _cursiva_',
    'Título\n=====',
    '- a\n\n- b (lista suelta)',
    '#### H4 se guarda en bruto',
    '<div>html suelto</div>',
    'línea\ncon salto',
    '> [!warning]- Plegable con título\n> cuerpo',
    '1) paréntesis\n2) otro',
    'texto [^1]\n\n[^1]: nota',
    '$$\nx^2\n$$',
  ];
  for (const md of normalizables) {
    it(`idempotente: ${JSON.stringify(md).slice(0, 40)}`, () => {
      const una = ida(md);
      expect(ida(una)).toBe(una);
    });
  }

  it('no pierde texto en los normalizables', () => {
    for (const md of normalizables) {
      const palabras = md.match(/[\p{L}]{3,}/gu) ?? [];
      const out = ida(md);
      for (const p of palabras) expect(out).toContain(p);
    }
  });

  it('wikilink se convierte en elemento en línea', () => {
    const [b] = mdBloques('a [[Página#ancla|alias]] b');
    expect(b.content?.[1]).toEqual({ type: 'wikilink', props: { target: 'Página', anchor: 'ancla', alias: 'alias' } });
  });

  it('bloques editados con espacios dentro de estilos', () => {
    expect(bloquesMd([{ type: 'paragraph', content: [{ type: 'text', text: 'hola ', styles: { bold: true } }, { type: 'text', text: 'mundo', styles: {} }] }])).toBe('**hola** mundo');
  });

  it('protege líneas que parecerían bloques', () => {
    const md = bloquesMd([{ type: 'paragraph', content: [{ type: 'text', text: '# no soy título', styles: {} }] }]);
    expect(mdBloques(md)[0].type).toBe('paragraph');
  });

  it('propiedad: 300 documentos aleatorios son estables', () => {
    const piezas = ['Hola', '**fuerte**', '*suave*', '`x`', '[[Pág]]', '[l](https://a.b)', '#tag', 'á é ñ', '3 * 4', '_a_'];
    const bloques = ['# T', '## S', '- i', '- [ ] t', '1. n', '> c', '---', '```\nc\n```', '> [!note]\n> n', 'p'];
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 9301 + 49297) % 233280; return Math.floor((seed / 233280) * n); };
    for (let k = 0; k < 300; k++) {
      const doc = Array.from({ length: 1 + rnd(6) }, () => {
        const b = bloques[rnd(bloques.length)];
        if (b.startsWith('```') || b === '---') return b;
        return b + ' ' + Array.from({ length: 1 + rnd(4) }, () => piezas[rnd(piezas.length)]).join(' ');
      }).join('\n\n');
      const una = ida(doc);
      expect(ida(una), doc).toBe(una);
    }
  });
});

describe('texto', () => {
  it('extrae enlaces fuera del código', () => {
    const r = extraerEnlaces('[[A]] `[[B]]` ![[C.base]]\n```\n[[D]]\n```\n[[E#x|y]]');
    expect(r.map((x) => x.destino)).toEqual(['A', 'C.base', 'E']);
    expect(r[2]).toMatchObject({ ancla: 'x', alias: 'y' });
  });
  it('extrae etiquetas', () => {
    expect(extraerEtiquetas('# Título\nTexto #uno y #proyecto/web, #1 no, [[P#ancla]] no, `#code` no')).toEqual(['uno', 'proyecto/web']);
  });
  it('renombra enlaces sin tocar código ni otros', () => {
    expect(renombrarEnlaces('[[Viejo]] [[viejo#a|b]] [[Viejoso]] `[[Viejo]]`', 'Viejo', 'Nuevo')).toBe('[[Nuevo]] [[Nuevo#a|b]] [[Viejoso]] `[[Viejo]]`');
  });
  it('nombre de archivo seguro', () => {
    expect(nombreArchivo('a/b: c?')).toBe('a-b- c-');
    expect(nombreArchivo('   ')).toBe('Sin título');
  });
  it('frontmatter ida y vuelta', () => {
    const t = escribirMd({ id: 'x', tags: ['a', 'b'], fecha: '2026-12-01' }, 'Cuerpo');
    expect(leerMd(t)).toEqual({ meta: { id: 'x', tags: ['a', 'b'], fecha: '2026-12-01' }, cuerpo: 'Cuerpo\n' });
    expect(leerMd('sin frontmatter').meta).toEqual({});
  });
});

describe('base en línea', () => {
  it('![[Base]] en su propia línea es un bloque y vuelve igual', () => {
    const md = 'Antes\n\n![[Tareas]]\n\nDespués';
    expect(mdBloques(md)[1]).toEqual({ type: 'baseEmbed', props: { target: 'Tareas' } });
    expect(bloquesMd(mdBloques(md))).toBe(md);
  });
});

describe('enlaces a encabezado', () => {
  it('[[#Tema]] dentro de la página se convierte en enlace y vuelve igual', async () => {
    const { mdBloques, bloquesMd } = await import('./mdblocks');
    const md = 'ver [[#Tema 3]] y [[Otra#Intro|aquí]]';
    const b = mdBloques(md);
    const ics = (b[0] as { content: { type: string; props?: { target: string; anchor: string } }[] }).content.filter((x) => x.type === 'wikilink');
    expect(ics.map((x) => [x.props!.target, x.props!.anchor])).toEqual([['', 'Tema 3'], ['Otra', 'Intro']]);
    expect(bloquesMd(b as never)).toBe(md);
  });
});
