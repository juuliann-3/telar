import { describe, expect, it } from 'vitest';
import { renderizar, urlPublica } from './publicar';

describe('publicar', () => {
  it('sanea HTML y solo enlaza páginas publicadas', async () => {
    const html = await renderizar('Hola [[Pública|alias]] y [[Privada]] <script>alert(1)</script> <img src=x onerror=alert(1)>\n\n> [!tip]\n> ojo', new Map([['publica', 'publica-abc123']]));
    expect(html).toContain('<a href="../publica-abc123/">alias</a>');
    expect(html).toContain('Privada');
    expect(html).not.toContain('Privada</a>');
    expect(html).not.toMatch(/<script|onerror/);
    expect(html).toContain('<strong>Consejo</strong>');
  });
  it('url de GitHub Pages', () => {
    expect(urlPublica('julian/notas-publicadas', 'x')).toBe('https://julian.github.io/notas-publicadas/p/x/');
    expect(urlPublica('julian/julian.github.io', 'x')).toBe('https://julian.github.io/p/x/');
  });
});
