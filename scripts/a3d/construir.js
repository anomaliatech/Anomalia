// Compila src/motor.js (con src/secuencia.json dentro) a ../../assets/a3d/motor-<huella8>.js, apunta ese nombre en
// ../../a3d.js y borra las secuencias de imágenes que ya no usa (assets/a3d/sec-*).
// Uso: node construir.js [--tamano]   (--tamano: dice el peso comprimido; el tope es 20 KB en gzip)
// Antes, si cambian las imágenes: node secuencia.js --de <carpeta de maestras>
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..', '..');
const salida = path.join(raiz, 'assets', 'a3d');
const TOPE_GZIP = 20 * 1024;

const r = await build({
  entryPoints: [path.join(aqui, 'src', 'motor.js')], bundle: true, format: 'esm', minify: true,
  target: ['es2020'], write: false, legalComments: 'eof', logLevel: 'warning',
});
const codigo = Buffer.from(r.outputFiles[0].contents);
const huella = createHash('sha256').update(codigo).digest('hex').slice(0, 8);
const nombre = `motor-${huella}.js`;
fs.mkdirSync(salida, { recursive: true });
for (const f of fs.readdirSync(salida)) if (/^motor-[0-9a-f]{8}\.js$/.test(f) && f !== nombre) fs.rmSync(path.join(salida, f));
fs.writeFileSync(path.join(salida, nombre), codigo);
// las imágenes: solo se queda la secuencia que nombra src/secuencia.json
const sec = JSON.parse(fs.readFileSync(path.join(aqui, 'src', 'secuencia.json'), 'utf8')).dir.split('/').pop();
if (!fs.existsSync(path.join(salida, sec))) { console.error(`✗ falta assets/a3d/${sec}: node secuencia.js --de <maestras>`); process.exit(1); }
for (const f of fs.readdirSync(salida)) if (/^sec-[0-9a-f]{8}$/.test(f) && f !== sec) fs.rmSync(path.join(salida, f), { recursive: true, force: true });

// el cargador de la raíz lleva el nombre entre dos marcas
const cargador = path.join(raiz, 'a3d.js');
const t = fs.readFileSync(cargador, 'utf8');
const nuevo = t.replace(/(\/\*motor\*\/')[^']*('\/\*\/motor\*\/)/, `$1/assets/a3d/${nombre}$2`);
if (nuevo === t && !t.includes(`/assets/a3d/${nombre}`)) { console.error('✗ a3d.js no tiene la marca /*motor*/…/*/motor*/'); process.exit(1); }
fs.writeFileSync(cargador, nuevo);

const gz = gzipSync(codigo, { level: 9 }).length;
console.log(`✓ assets/a3d/${nombre}: ${(codigo.length / 1024).toFixed(1)} KB, ${(gz / 1024).toFixed(1)} KB en gzip (tope ${TOPE_GZIP / 1024} KB)`);
if (gz > TOPE_GZIP) { console.error('✗ pasa del tope de peso'); process.exit(1); }
