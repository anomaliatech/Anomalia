// Prepara la secuencia de la «A» para la web: de las imágenes maestras de Blender (PNG con alfa, fuera del repo) a
// WebP con alfa recortados, en assets/a3d/sec-<huella8>/<juego>/…, y escribe src/secuencia.json (lo que el motor
// necesita para colocar cada fotograma). Después hay que compilar el motor: `npm run construir`.
// Uso: node secuencia.js --de <carpeta con encuadre.json y s0/ s1/ s2/ s3/ sombra/> [--juegos 1200,640] [--q 68]
//      [--sumar 1368]  (añade ese juego a los que ya hay, sin volver a hacer los demás)
//      [--extra s2:3200] [--formato webp|avif] [--crf 30] [--medir <carpeta>]  (--medir: no instala nada; deja ahí las imágenes y dice el peso)
// Las maestras las saca scripts/a3d/blender/secuencia_a.py. Hace falta FFmpeg en el PATH (libwebp).
// Un fotograma que falte en las maestras se apunta como hueco (null): el motor pinta el más cercano.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..', '..');
const salida = path.join(raiz, 'assets', 'a3d');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const origen = arg('--de');
if (!origen || !fs.existsSync(path.join(origen, 'encuadre.json'))) { console.error('✗ falta --de <carpeta de maestras con encuadre.json>'); process.exit(1); }
// --sumar: los juegos instalados se copian tal cual y solo se hacen los nuevos, con las mismas maestras
const SUMAR = arg('--sumar', '').split(',').filter(Boolean).map(Number);
const PREVIA = SUMAR.length ? JSON.parse(fs.readFileSync(path.join(aqui, 'src', 'secuencia.json'), 'utf8')) : null;
const JUEGOS = PREVIA ? [...PREVIA.juegos.filter((j) => !j.secs).map((j) => j.ancho), ...SUMAR] : arg('--juegos', '1200,640').split(',').map(Number);
// juegos de más solo para alguna secuencia (p. ej. --extra s2:3200): la «A» atracada se pinta más grande que la que gira
const EXTRA = {};
if (PREVIA) for (const j of PREVIA.juegos) for (const sec of j.secs || []) (EXTRA[sec] = EXTRA[sec] || []).push(j.ancho);
for (const t of (arg('--extra', '') || '').split(',').filter(Boolean)) { const [sec, j] = t.split(':'); (EXTRA[sec] = EXTRA[sec] || []).push(Number(j)); }
const juegosDe = (sec) => [...new Set([...JUEGOS, ...(EXTRA[sec] || [])])];
const TODOS = [...new Set([...JUEGOS, ...Object.values(EXTRA).flat()])].sort((a, b) => b - a);
const Q = arg('--q', '68');
const FORMATO = arg('--formato', 'webp');           // webp | avif (AV1 con el alfa en una segunda pista)
const CRF = arg('--crf', '30');
const CRF_ALFA = arg('--crf-alfa', CRF);             // AVIF: calidad del alfa (más baja = más fiel; que no deje restos en la franja del borde)
const MEDIR = arg('--medir', '');
const FRANJA = 8;                                   // px de la imagen servida, junto al borde del recorte, con alfa 0 (y 3 px más de fundido)
const RADIAL = 32;                                  // la sombra: su máscara radial llega a 0 estos px antes del borde
const enc = JSON.parse(fs.readFileSync(path.join(origen, 'encuadre.json'), 'utf8'));
const [MW, MH] = enc.marco;

// la lista de fotogramas: [secuencia, nombre, datos]
const lista = [];
for (const s of ['s0', 's1', 's3']) (enc[s] || []).forEach((d, i) => lista.push([s, String(i).padStart(3, '0'), d]));
if (enc.s2) for (const k of ['a', 'b']) if (enc.s2[k]) lista.push(['s2', k, enc.s2[k]]);
if (enc.sombra) lista.push(['sombra', 'a', enc.sombra]);

const ffmpeg = (args) => new Promise((res, rej) => {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; p.stderr.on('data', (d) => { err += d; });
  p.on('close', (c) => (c ? rej(new Error(err.trim() || 'ffmpeg ' + c)) : res()));
  p.on('error', rej);
});
const medida = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };   // ancho y alto de un PNG

const tmp = MEDIR ? path.resolve(MEDIR) : fs.mkdtempSync(path.join(os.tmpdir(), 'a3d-sec-'));
const trabajos = [];
for (const [sec, nombre, d] of lista) {
  const png = path.join(origen, sec, `${sec}-${nombre}.png`);
  if (!d || !fs.existsSync(png)) continue;
  d.esta = true;
  for (const j of juegosDe(sec)) if (!PREVIA || SUMAR.includes(j)) trabajos.push({ png, c: d.c, j, sec, sale: path.join(tmp, String(j), `${sec}-${nombre}.${FORMATO}`) });
}
for (const j of TODOS) fs.mkdirSync(path.join(tmp, String(j)), { recursive: true });
if (PREVIA) for (const j of PREVIA.juegos) fs.cpSync(path.join(raiz, PREVIA.dir, j.id), path.join(tmp, j.id), { recursive: true });
// lo que se revisa al final (fotogramas negros): de cada imagen, solo la del juego más pequeño; la sombra no
const revisar = trabajos.filter((t) => t.sec !== 'sombra' && t.j === Math.min(...(PREVIA ? SUMAR : juegosDe(t.sec))));

async function uno(t) {
  const [w0] = medida(t.png);
  const e = w0 / MW;                                 // las maestras pueden venir a menos tamaño que el marco (provisionales)
  const [x, y, w, h] = t.c;
  const k = t.j / MW;
  const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
  // la sombra lleva una máscara radial (elipse inscrita, a 0 RADIAL px antes del borde); lo demás, alfa 0 en la franja del borde
  const mascara = t.sec === 'sombra'
    ? `(1-st(0,clip((hypot((X-W/2)/(W/2-${RADIAL}),(Y-H/2)/(H/2-${RADIAL}))-0.4)/0.6,0,1))*ld(0)*(3-2*ld(0)))`
    : `clip((min(min(X,W-1-X),min(Y,H-1-Y))-${FRANJA})/3,0,1)`;
  // alfa de menos de 2/255 a cero → recorte → alfa asociado (no salen cercos oscuros al reducir) → tamaño → alfa sin asociar → máscara
  const vf = [
    'format=rgba', "lut=a='if(lt(val,2),0,val)'",
    `crop=${Math.round(w * e)}:${Math.round(h * e)}:${Math.round(x * e)}:${Math.round(y * e)}`,
    'format=gbrap', 'premultiply=inplace=1', `scale=${W}:${H}:flags=lanczos+accurate_rnd+full_chroma_int`, 'unpremultiply=inplace=1',
    `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*${mascara}'`,
  ].join(',');
  if (FORMATO === 'avif') {
    await ffmpeg(['-i', t.png, '-filter_complex', `[0:v]${vf},format=rgba,split[c][a];[c]scale=out_color_matrix=bt709:out_range=full,format=yuv444p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=iec61966-2-1:range=pc[c2];[a]alphaextract,format=gray,setparams=colorspace=bt709:range=pc[a2]`,
      '-map', '[c2]', '-map', '[a2]', '-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', CRF, '-crf:v:1', CRF_ALFA, '-cpu-used', '4', '-f', 'avif', t.sale]);
  } else await ffmpeg(['-i', t.png, '-vf', vf, '-frames:v', '1', '-c:v', 'libwebp', '-quality', Q, '-compression_level', '6', t.sale]);
}
let hechos = 0;
async function obrero() { for (;;) { const t = trabajos.pop(); if (!t) return; await uno(t); if (++hechos % 100 === 0) console.log(`  ${hechos} imágenes…`); } }
await Promise.all(Array.from({ length: Math.max(2, Math.min(8, os.cpus().length - 2)) }, obrero));

// Fotogramas negros: un fallo pasajero de la GPU puede dejar una maestra con la silueta bien pero el color a cero
// (pasó el 17/12 con s1 123-154: la «A» se veía negra al pasar de canto). Se mira el juego más pequeño de cada
// fotograma (no la sombra, que es oscura a propósito) y, si casi todo lo que se ve es negro, no se instala nada.
const negros = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (;;) {
    const t = revisar.pop(); if (!t) return;
    const raw = await new Promise((res, rej) => {
      const p = spawn('ffmpeg', ['-loglevel', 'error', '-i', t.sale, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
      const trozos = []; p.stdout.on('data', (d) => trozos.push(d));
      p.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res(Buffer.concat(trozos)))); p.on('error', rej);
    });
    let vis = 0, neg = 0;
    for (let i = 0; i < raw.length; i += 4) if (raw[i + 3] > 128) { vis++; if (raw[i] + raw[i + 1] + raw[i + 2] < 24) neg++; }
    if (vis && neg / vis > 0.5) negros.push(path.basename(t.sale));
  }
}));
if (negros.length) {
  console.error(`✗ ${negros.length} fotogramas salen negros (la maestra tiene el color a cero): ${negros.sort().join(' ')}`);
  console.error('  vuelve a renderizarlos con secuencia_a.py --solo <sec>:<índices> --rehacer y repite. No se ha instalado nada.');
  if (!MEDIR) fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}

// la huella sale de todo lo que se sirve y de las medidas
const h = createHash('sha256');
const pesos = {};
for (const j of TODOS) {
  pesos[j] = { total: 0 };
  for (const f of fs.readdirSync(path.join(tmp, String(j))).sort()) {
    const b = fs.readFileSync(path.join(tmp, String(j), f));
    h.update(`${j}/${f}`).update(b);
    const sec = f.split('-')[0];
    pesos[j][sec] = (pesos[j][sec] || 0) + b.length; pesos[j].total += b.length;
  }
}
const cortos = (s) => (enc[s] || []).map((d) => (d && d.esta ? (d.pie ? [...d.c, ...d.pie] : d.c) : null));
const datos = {
  marco: enc.marco, ref: enc.ref, fuera: enc.fuera, giro: enc.giro,
  juegos: TODOS.map((j) => { const secs = Object.keys(pesos[j]).filter((k) => k !== 'total').sort(); return JUEGOS.includes(j) ? { id: String(j), ancho: j, bytes: pesos[j].total } : { id: String(j), ancho: j, bytes: pesos[j].total, secs }; }),
  s0: cortos('s0'), s1: cortos('s1'), s2: enc.s2 ? { a: enc.s2.a.c, b: enc.s2.b ? enc.s2.b.c : null } : null, s3: cortos('s3'),
  sombra: enc.sombra && enc.sombra.esta ? enc.sombra.c : null, ext: FORMATO,
};
h.update(JSON.stringify(datos));
const huella = h.digest('hex').slice(0, 8);
datos.dir = `/assets/a3d/sec-${huella}`;

const kb = (n) => (n / 1024).toFixed(0).padStart(6) + ' KB';
const resumen = () => { for (const j of TODOS) {
  const p = pesos[j], n = (s) => cortos(s).filter(Boolean).length;
  console.log(`✓ ${FORMATO} ${j}: ${kb(p.total)} (${p.total} B)  ·  s1 ${n('s1')} × ${kb((p.s1 || 0) / Math.max(1, n('s1')))}  s2 ${kb(p.s2 || 0)}  s3 ${n('s3')} × ${kb((p.s3 || 0) / Math.max(1, n('s3')))}  sombra ${kb(p.sombra || 0)}`);
} };
if (MEDIR) { resumen(); process.exit(0); }
fs.mkdirSync(salida, { recursive: true });
const destino = path.join(salida, `sec-${huella}`);
for (const f of fs.readdirSync(salida)) if (/^sec-[0-9a-f]{8}$/.test(f)) fs.rmSync(path.join(salida, f), { recursive: true, force: true });
fs.cpSync(tmp, destino, { recursive: true });
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(aqui, 'src', 'secuencia.json'), JSON.stringify(datos) + '\n');

resumen();
console.log('  ahora: npm run construir');
