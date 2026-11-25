// Recorrido real de la UI de sincronización con dos "dispositivos" (dos contextos de navegador)
// y GitHub simulado (las peticiones a api.github.com las responde el GitHub falso).
import { chromium, type Page, type BrowserContext } from 'playwright';
import { crearGitHubFalso } from '../src/sync/fakeGithub';

const OUT = '/home/claude/app-notas-hibrida/replica/clone-screens';
const URL = 'http://localhost:4173/';
const datos = crearGitHubFalso({ vacio: true });
const pub = crearGitHubFalso({ publico: true });
const errs: string[] = [];

async function conectarGitHub(ctx: BrowserContext) {
  await ctx.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const fake = req.url().includes('/notas-publicadas') ? pub : datos;
    if (process.env.DBG) console.log('REQ', req.method(), req.url().slice(22), (await req.allHeaders()).authorization);
    const r = await fake.fetch(req.url(), { method: req.method(), headers: await req.allHeaders(), body: req.postData() ?? undefined });
    await route.fulfill({ status: r.status, body: await r.text(), headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
  });
}
const vigilar = (p: Page) => { p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); };

async function configurar(p: Page, esp: string | null, dispositivo: string) {
  await p.goto(URL + (esp ? `#/w/${esp}/ajustes` : '#/ajustes'));
  await p.fill('input[placeholder="usuario/notas-datos"]', 'julian/notas-datos'); await p.keyboard.press('Tab');
  await p.fill('input[placeholder="usuario/notas-publicadas"]', 'julian/notas-publicadas'); await p.keyboard.press('Tab');
  await p.fill('input[placeholder="portátil"]', dispositivo); await p.keyboard.press('Tab');
  await p.fill('input[type=password]', 'token-bueno');
  await p.click('button:has-text("Conectar")');
  await p.waitForTimeout(2500); console.log('STATUS:', await p.locator('[role=status]').allTextContents());
  await p.waitForSelector('[role=status]:has-text("Conectado")', { timeout: 10000 });
  await p.waitForTimeout(800);
}

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
// ---------- dispositivo A ----------
const ctxA = await b.newContext({ viewport: { width: 1440, height: 900 } });
await conectarGitHub(ctxA);
const A = await ctxA.newPage(); vigilar(A);
await A.goto(URL);
await A.click('button:has-text("Crear espacio")');
await A.waitForSelector('text=Recientes');
const esp = A.url().split('#/w/')[1].split('/')[0];
// token mal → error claro
await A.goto(URL + `#/w/${esp}/ajustes`);
await A.fill('input[placeholder="usuario/notas-datos"]', 'julian/notas-datos'); await A.keyboard.press('Tab');
await A.fill('input[type=password]', 'malo'); await A.click('button:has-text("Conectar")');
await A.waitForSelector('[role=status]:has-text("token no es válido")');
console.log('token malo -> mensaje OK');
await configurar(A, esp, 'portatil');
await A.screenshot({ path: `${OUT}/S24-github.png` });
const files = [...datos.archivos().keys()];
console.log('A subió', files.length, 'archivos; commits:', datos.historial());
// ---------- dispositivo B (otro navegador, sin datos) ----------
const ctxB = await b.newContext({ viewport: { width: 390, height: 844 } });
await conectarGitHub(ctxB);
const B = await ctxB.newPage(); vigilar(B);
await configurar(B, null, 'movil');
await B.goto(URL);
await B.waitForSelector('text=Mis notas');
console.log('B ve el espacio:', await B.locator('main li').allTextContents());
await B.goto(URL + `#/w/${esp}`);
await B.click('button[aria-label="Abrir barra lateral"]');
await B.click('[role=tree] >> text=Bienvenida');
await B.waitForSelector('.editor-notas .wikilink');
await B.waitForTimeout(500);
// B escribe algo al final
await B.click('.editor-notas [data-content-type="callout"]');
await B.keyboard.press('End');
await B.keyboard.press('Enter'); await B.keyboard.press('Enter');
await B.keyboard.type('Escrito desde el móvil');
await B.waitForTimeout(7000); // autosync 5 s tras dejar de escribir
console.log('commits tras editar en B:', datos.historial().slice(0, 2));
const bien = [...datos.archivos()].find(([p]) => p.endsWith('/Bienvenida.md'))![1];
console.log('repo contiene el texto de B:', bien.includes('Escrito desde el móvil'));
// ---------- A recibe el cambio ----------
await A.goto(URL + `#/w/${esp}`);
await A.click('[role=tree] >> text=Bienvenida');
await A.waitForTimeout(2500);
await A.locator('button[aria-label^="Sincronizado"], button[aria-label^="Cambios"], button[aria-label^="Sincronizando"]').first().click();
await A.waitForTimeout(1500);
console.log('A ve el texto de B:', (await A.locator('.editor-notas').textContent())?.includes('Escrito desde el móvil'));
await A.screenshot({ path: `${OUT}/S04-sincronizado.png` });
// ---------- publicar desde A ----------
await A.click('[role=tree] >> text=Proyectos');
await A.waitForTimeout(400);
await A.click('button:has-text("Compartir")');
await A.click('label:has-text("Incluir subpáginas")');
await A.click('button[role=switch]');
await A.waitForSelector('input[value^="https://julian.github.io/notas-publicadas/p/proyectos-"]', { timeout: 10000 });
await A.screenshot({ path: `${OUT}/S20.png` });
console.log('publicadas:', [...pub.archivos().keys()]);
const htmlProy = [...pub.archivos()].find(([p]) => p.startsWith('p/proyectos-'))![1];
await A.setContent(htmlProy); await A.screenshot({ path: `${OUT}/S21.png` });
console.log('ERRORES:', JSON.stringify(errs));
await b.close();
