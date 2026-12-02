// Iconos de la aplicación (fase 5) a partir del logotipo (img/logo.svg):
// el escudo sobre un fondo azul noche, en PNG, para la pestaña del iPhone
// (apple-touch-icon, 180), la web instalable (192 y 512) y el icono
// «adaptable» de Android (512, con el escudo dentro de la zona segura).
//
//   node herramientas/iconos.cjs        (los deja en img/; luego npm run empaquetar)
//
// Usa el Chromium de Playwright para dibujar el SVG tal cual se ve en la web.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const LOGO = readFileSync(join(ROOT, 'img', 'logo.svg'), 'utf8');

/** [archivo, tamaño, parte del lado que ocupa el escudo] */
const ICONOS = [
  ['icono-180.png', 180, 0.8],
  ['icono-192.png', 192, 0.8],
  ['icono-512.png', 512, 0.8],
  ['icono-512-adaptable.png', 512, 0.62],
];

const page = (size, share) => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:radial-gradient(90% 90% at 50% 30%, #24365c 0%, #0f1830 55%, #070b16 100%)">
  <div style="width:${Math.round(size * share)}px;height:${Math.round(size * share)}px;filter:drop-shadow(0 ${Math.round(size / 40)}px ${Math.round(size / 25)}px rgba(0,0,0,.55))">${LOGO.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
</div></body></html>`;

(async () => {
  const browser = await chromium.launch();
  for (const [file, size, share] of ICONOS) {
    const p = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await p.setContent(page(size, share));
    await p.screenshot({ path: join(ROOT, 'img', file), omitBackground: false });
    await p.close();
    console.log(`img/${file}`);
  }
  await browser.close();
})();
