// Genera src/styles/tokens.css desde replica/design/tokens.json.
// Ejecutar tras cambiar tokens (p. ej. al rebrandear): npm run tokens
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../replica/design/tokens.json');
const out = resolve(here, '../src/styles/tokens.css');
// En el repositorio público (solo app/) no está la carpeta de diseño: se usa el tokens.css ya generado y guardado.
if (!existsSync(src)) {
  if (!existsSync(out)) { console.error('Falta src/styles/tokens.css y no hay tokens.json para generarlo'); process.exit(1); }
  console.log('tokens: sin replica/design/tokens.json, uso el tokens.css guardado');
  process.exit(0);
}
const t = JSON.parse(readFileSync(src, 'utf8'));

const light = [], dark = [], theme = [];
for (const [k, v] of Object.entries(t.color)) {
  if (k.startsWith('dark-')) dark.push(`  --${k.slice(5)}: ${v};`);
  else {
    light.push(`  --${k}: ${v};`);
    theme.push(`  --color-${k}: var(--${k});`);
  }
}

const px = (n) => `${n}px`;
const misc = [];
for (const [k, v] of Object.entries(t.font)) { misc.push(`  --font-${k}: ${v};`); }
for (const [k, v] of Object.entries(t.type)) {
  misc.push(`  --text-${k}: ${px(v.size)};`, `  --text-${k}--line-height: ${px(v.line)};`, `  --text-${k}--font-weight: ${v.weight};`);
}
for (const [k, v] of Object.entries(t.radius)) misc.push(`  --radius-${k}: ${px(v)};`);
for (const [k, v] of Object.entries(t.shadow)) misc.push(`  --shadow-${k}: ${v};`);
misc.push(`  --spacing: 4px;`);
for (const [k, v] of Object.entries(t.motion)) misc.push(`  --motion-${k}: ${v};`);
for (const [k, v] of Object.entries(t.layout)) if (typeof v === 'number') misc.push(`  --layout-${k}: ${px(v)};`);

const css = `/* GENERADO por scripts/gen-tokens.mjs desde replica/design/tokens.json. No editar a mano. */
:root, [data-theme='light'] {
${light.join('\n')}
  color-scheme: light;
}
[data-theme='dark'] {
${dark.join('\n')}
  color-scheme: dark;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
${dark.map((l) => '  ' + l).join('\n')}
    color-scheme: dark;
  }
}
@theme inline {
${theme.join('\n')}
}
@theme {
${misc.join('\n')}
}
`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, css);
console.log('tokens.css generado:', light.length, 'colores claros,', dark.length, 'oscuros');
