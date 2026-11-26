import { parse, stringify } from 'yaml';

/** Claves del frontmatter que gestiona la app (no son propiedades del usuario). */
export const INTERNAS = ['id', 'icono', 'portada', 'orden', 'plantilla', 'diaria', 'favorita', 'papelera', 'creado', 'titulo', 'titulo_original', 'padre', 'base'] as const;

export interface ArchivoMd {
  meta: Record<string, unknown>;
  cuerpo: string;
}

export function leerMd(texto: string): ArchivoMd {
  const t = texto.replace(/^﻿/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(t);
  if (!m) return { meta: {}, cuerpo: t };
  let meta: Record<string, unknown> = {};
  try {
    const p = parse(m[1]);
    if (p && typeof p === 'object' && !Array.isArray(p)) meta = p as Record<string, unknown>;
  } catch {
    // frontmatter roto: se conserva como texto para no perderlo
    return { meta: {}, cuerpo: t };
  }
  return { meta, cuerpo: t.slice(m[0].length).replace(/^\r?\n/, '') };
}

export function escribirMd(meta: Record<string, unknown>, cuerpo: string): string {
  const limpio = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)));
  const fm = Object.keys(limpio).length ? `---\n${stringify(limpio, { lineWidth: 0 }).trimEnd()}\n---\n\n` : '';
  return fm + cuerpo.replace(/\s+$/, '') + '\n';
}
