# Telar

Notas enlazadas y bases de datos (tabla, tablero, calendario, lista y galería) sobre tus propios archivos Markdown. Funciona sin conexión como app instalable desde el navegador y sincroniza gratis con un repositorio tuyo de GitHub.

- **App:** `https://<tu-usuario>.github.io/telar/`
- **Qué es:** `presentacion.html` · **Privacidad:** `privacidad.html`

## Desarrollo

```bash
npm ci
npm run dev          # http://localhost:5173
npx vitest run       # tests unitarios
npx playwright test  # tests e2e (necesita Chrome)
npm run build        # versión de producción en dist/
```

Cada push a `main` pasa los tests unitarios, construye y publica en GitHub Pages (`.github/workflows/pages.yml`).

## Cómo guarda los datos

En el navegador (IndexedDB). Si conectas GitHub en Ajustes, cada espacio se guarda como Markdown con frontmatter en `espacios/<id>/` de tu repositorio privado. El token solo se envía a `api.github.com`.
