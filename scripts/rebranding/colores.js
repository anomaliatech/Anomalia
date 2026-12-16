#!/usr/bin/env node
'use strict';
/*
 * Escáner de color del cambio de imagen. Sin dependencias.
 *
 *   node scripts/rebranding/colores.js [--raiz <carpeta>] [--estricto]
 *
 * Analiza *.html, *.css y *.js de la raíz, site.webmanifest y scripts/og-tpl.html.
 * Lista (archivo:línea<TAB>tipo<TAB>texto) cada literal de color (hex, rgb[a](), hsl[a](), colores con nombre
 * en propiedades de color y en atributos SVG fill|stroke|stop-color y style="…"), cada gradient(, color-mix(,
 * box-shadow, text-shadow, filter, backdrop-filter, cada border-radius con su valor y las familias Fraunces|Manrope.
 * No analiza el interior de los bloques JSON-LD. Los <template> SÍ se analizan.
 *
 * --estricto: lo permitido por la lista blanca no cuenta; sale con código 1 si queda algo.
 * Lista blanca: marca.css entero; var(--…); transparent, currentColor, inherit, none; el color-mix exacto
 *   color-mix(in srgb,var(--an-tinta) 60%,transparent); border-radius cuyos valores sean var(--an-radio-*), 0, inherit o 50%;
 *   filter:blur( dentro de @keyframes; data-URI de máscaras (propiedad mask); sombras y filtros con valor none o var(--…).
 *   Además, del plan (C6): #FFFFFF en <meta name="theme-color"> y en theme_color/background_color de site.webmanifest.
 *   Y la excepción decidida en la fase 1a: border-radius:1px de la barra de tramos de cuestionario.css (.cq-tramo b).
 */
const fs = require('fs');
const path = require('path');

// ---------- argumentos ----------
const args = process.argv.slice(2);
let raiz = process.cwd();
let estricto = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--raiz') raiz = path.resolve(args[++i]);
  else if (args[i] === '--estricto') estricto = true;
  else if (args[i] === '--ayuda' || args[i] === '-h') {
    console.log('Uso: node scripts/rebranding/colores.js [--raiz <carpeta>] [--estricto]');
    process.exit(0);
  } else { console.error('Argumento desconocido: ' + args[i]); process.exit(2); }
}
if (!fs.existsSync(raiz)) { console.error('No existe la raíz: ' + raiz); process.exit(2); }

const NOMBRES = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen').split(' '));

// propiedades CSS cuyo valor puede llevar un color con nombre
const PROP_COLOR = /^(?:-webkit-)?(?:color|background|background-color|border|border-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?(?:-color)?|border-color|outline|outline-color|fill|stroke|stop-color|flood-color|lighting-color|caret-color|accent-color|text-decoration|text-decoration-color|text-emphasis-color|column-rule|column-rule-color|text-fill-color|text-stroke-color|text-stroke|tap-highlight-color|scrollbar-color|box-shadow|text-shadow|mask|-webkit-mask)$/i;
const PROP_COLOR_FULL = (p) => PROP_COLOR.test(p.replace(/^-webkit-/, '')) || PROP_COLOR.test(p);

const COLOR_MIX_OK = 'color-mix(in srgb,var(--an-tinta) 60%,transparent)';

// ---------- utilidades ----------
const blank = (s) => s.replace(/[^\n]/g, ' ');
function lineaDe(texto) {
  const lineas = [0];
  for (let i = 0; i < texto.length; i++) if (texto[i] === '\n') lineas.push(i + 1);
  return (off) => { let lo = 0, hi = lineas.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lineas[m] <= off) lo = m; else hi = m - 1; } return lo + 1; };
}
const compacta = (s) => s.replace(/\s+/g, ' ').trim();
const sinEspacios = (s) => s.replace(/\s*,\s*/g, ',').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
const recorta = (s, n = 110) => { s = compacta(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// ---------- análisis CSS (declaraciones con su contexto) ----------
const GRUPOS = /^@(?:-webkit-)?(?:media|supports|layer|container|keyframes|document|scope|starting-style)\b/i;
function declaraciones(texto, base, comoLista) {
  // devuelve [{prop, valor, off (inicio del valor en el archivo), kf}]
  const out = [];
  const pila = comoLista ? [{ t: 'decl', kf: false }] : [];
  let ini = 0, q = null, par = 0;
  const procesa = (fin) => {
    const top = pila[pila.length - 1];
    const trozo = texto.slice(ini, fin);
    if (top && top.t === 'decl') {
      const c = trozo.indexOf(':');
      if (c > 0) {
        const prop = trozo.slice(0, c).trim().toLowerCase();
        if (/^[-\w]+$/.test(prop)) out.push({ prop, valor: trozo.slice(c + 1), off: base + ini + c + 1, kf: !!top.kf });
      }
    }
  };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (q) { if (ch === '\\') i++; else if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === '(') { par++; continue; }
    if (ch === ')') { if (par) par--; continue; }
    if (par) continue;
    if (ch === '{') {
      const pre = texto.slice(ini, i).trim();
      const padre = pila[pila.length - 1];
      const kf = (padre && padre.kf) || /^@(?:-webkit-)?keyframes\b/i.test(pre);
      pila.push({ t: GRUPOS.test(pre) ? 'grupo' : 'decl', kf });
      ini = i + 1;
    } else if (ch === '}') { procesa(i); pila.pop(); ini = i + 1; }
    else if (ch === ';') { procesa(i); ini = i + 1; }
  }
  if (pila.length && ini < texto.length) procesa(texto.length);
  return out;
}

// ---------- recogida de hallazgos ----------
function escanea(abs, rel) {
  const base = path.basename(rel);
  const ext = path.extname(rel).toLowerCase();
  let txt = fs.readFileSync(abs, 'utf8').replace(/\r/g, ' ');
  const L = lineaDe(txt);
  const hall = [];
  const esMarca = base === 'marca.css';
  const esManifest = base === 'site.webmanifest';

  // regiones: [ini, fin, tipo]
  const reg = [];
  if (ext === '.css') reg.push([0, txt.length, 'css']);
  else if (ext === '.js') reg.push([0, txt.length, 'js']);
  else if (esManifest) reg.push([0, txt.length, 'json']);
  else {
    // HTML: quita JSON-LD y comentarios, localiza <style> y <script>
    txt = txt.replace(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>[\s\S]*?<\/script>/gi, (m) => blank(m));
    txt = txt.replace(/<!--[\s\S]*?-->/g, (m) => blank(m));
    let pos = 0;
    const re = /<(style|script)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let m;
    while ((m = re.exec(txt))) {
      const ini = m.index + m[0].indexOf('>') + 1;
      const fin = ini + m[2].length;
      if (ini > pos) reg.push([pos, m.index, 'html']);
      reg.push([m.index, ini, 'html']);
      reg.push([ini, fin, m[1].toLowerCase() === 'style' ? 'css' : 'js']);
      pos = fin;
    }
    reg.push([pos, txt.length, 'html']);
  }
  // comentarios dentro de css/js (se vacían manteniendo la longitud)
  const chars = txt.split('');
  for (const [a, b, t] of reg) {
    if (t === 'css' || t === 'js') {
      const sub = txt.slice(a, b);
      const limpio = sub.replace(/\/\*[\s\S]*?\*\//g, (x) => blank(x)).replace(t === 'js' ? /(^|[\s;{}()])\/\/[^\n]*/g : /$^/g, (x, p) => (p || '') + blank(x.slice((p || '').length)));
      for (let i = 0; i < limpio.length; i++) chars[a + i] = limpio[i];
    }
  }
  txt = chars.join('');

  const add = (off, tipo, texto, extra = {}) => hall.push(Object.assign({ archivo: rel, linea: L(off), tipo, texto: recorta(texto), permitido: null }, extra));

  // 1) Hallazgos sin contexto: funciones de color, degradados, color-mix, familias
  const reFn = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi;
  let m;
  while ((m = reFn.exec(txt))) {
    const fin = cierra(txt, m.index + m[0].length - 1);
    const t = m[1].toLowerCase();
    add(m.index, t.startsWith('rgb') ? 'rgba' : t.startsWith('hsl') ? 'hsl' : 'color-fn', txt.slice(m.index, fin));
  }
  const reGr = /\b((?:repeating-)?(?:linear|radial|conic)-gradient)\(/gi;
  while ((m = reGr.exec(txt))) add(m.index, 'gradient', txt.slice(m.index, cierra(txt, m.index + m[0].length - 1)));
  const reMix = /\bcolor-mix\(/gi;
  while ((m = reMix.exec(txt))) {
    const t = txt.slice(m.index, cierra(txt, m.index + m[0].length - 1));
    add(m.index, 'color-mix', t, { permitido: sinEspacios(t) === COLOR_MIX_OK ? 'color-mix del telón' : null });
  }
  const reFam = /\b(Fraunces|Manrope)\b/gi;
  while ((m = reFam.exec(txt))) add(m.index, 'fuente', m[0]);
  const reMono = /\bui-monospace\b/gi;
  while ((m = reMono.exec(txt))) add(m.index, 'fuente-sistema', m[0], { informativo: true });

  // 2) Por regiones
  for (const [a, b, t] of reg) {
    const sub = txt.slice(a, b);
    if (t === 'css') {
      for (const d of declaraciones(sub, a, false)) declaracion(d);
    } else if (t === 'js') {
      const reH = /(?<![\w&#/.\-])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
      while ((m = reH.exec(sub))) {
        const ant = sub.slice(Math.max(0, m.index - 45), m.index);
        if (/(querySelector(All)?|closest|matches|getElementById|hash|href|location|indexOf|startsWith|test|replace|split|scrollTo|a\[)\W{0,6}[\\'"`(=]*$/.test(ant)) continue;
        add(a + m.index, 'hex', m[0]);
      }
    } else if (t === 'json') {
      const reJ = /"(theme_color|background_color)"\s*:\s*"(#[0-9a-fA-F]{3,8})"/g;
      while ((m = reJ.exec(sub))) add(a + m.index, 'hex', m[2], { permitido: /^#fff(fff)?$/i.test(m[2]) ? '#FFFFFF en site.webmanifest' : null });
    } else { // html
      // atributos de color
      const reA = /(?<![\w:-])(fill|stroke|stop-color|flood-color|lighting-color|color|bgcolor|content)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
      while ((m = reA.exec(sub))) {
        const nombre = m[1].toLowerCase(), val = (m[2] != null ? m[2] : m[3]).trim();
        const off = a + m.index;
        if (/^#[0-9a-fA-F]{3,8}$/.test(val)) {
          const meta = nombre === 'content' ? /name\s*=\s*["']theme-color["']/i.test(sub.slice(Math.max(0, m.index - 80), m.index + m[0].length + 80)) : false;
          if (nombre === 'content' && !meta && !/^#[0-9a-fA-F]{6}$/.test(val)) continue;
          add(off, 'hex', `${nombre}="${val}"`, { permitido: meta && /^#fff(fff)?$/i.test(val) ? '#FFFFFF en theme-color' : null });
        } else if (nombre !== 'content') {
          const v = val.toLowerCase();
          if (NOMBRES.has(v)) add(off, 'nombre', `${nombre}="${val}"`);
        }
      }
      // style="…"
      const reS = /(?<![\w:-])style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
      while ((m = reS.exec(sub))) {
        const val = m[1] != null ? m[1] : m[2];
        const vOff = a + m.index + m[0].indexOf(val, m[0].indexOf('=') + 1);
        for (const d of declaraciones(val, vOff, true)) declaracion(d);
      }
    }
  }

  // 3) Una declaración CSS: valores con hex, nombres, sombras, filtros, radios
  function declaracion(d) {
    const { prop, valor, off, kf } = d;
    const v = compacta(valor.replace(/!important/i, ''));
    const sinPref = prop.replace(/^-(webkit|moz|ms|o)-/, '');
    const esVar = /^--/.test(prop);
    const mascara = /^mask/.test(sinPref);
    const delMask = mascara && /data:/i.test(v) ? 'data-URI de máscara' : null;
    // hex (y %23hex dentro de data-URI)
    let vv = v;
    // quita url(...) que no sean data: (rutas, ids de SVG)
    vv = vv.replace(/url\(\s*(?!["']?data:)(["']?)[^)]*\1\s*\)/gi, (x) => ' '.repeat(x.length));
    const reH = /(?:#|%23)([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
    let m;
    while ((m = reH.exec(vv))) add(off + valor.indexOf(m[0]), 'hex', `${prop}: ${m[0]}`, { permitido: delMask });
    // colores con nombre
    if (esVar || PROP_COLOR_FULL(prop)) {
      const sinFn = vv.replace(/(?:var|url)\([^)]*\)/gi, ' ').replace(/(["'])(?:\\.|(?!\1).)*\1/g, ' ');
      for (const tok of sinFn.split(/[\s,/()]+/)) {
        const tl = tok.toLowerCase();
        if (tl && NOMBRES.has(tl)) { add(off, 'nombre', `${prop}: ${tok}`, { permitido: delMask }); }
      }
    }
    const simple = /^(none|inherit|initial|unset|revert)$/i.test(v) || /^var\(--[^)]*\)$/i.test(v);
    if (sinPref === 'box-shadow') add(off, 'box-shadow', v, { permitido: simple ? 'none/var' : null });
    else if (sinPref === 'text-shadow') add(off, 'text-shadow', v, { permitido: simple ? 'none/var' : null });
    else if (sinPref === 'backdrop-filter') add(off, 'backdrop-filter', v, { permitido: simple ? 'none/var' : null });
    else if (sinPref === 'filter') add(off, 'filter', v, { permitido: simple ? 'none/var' : (kf && /^blur\(/i.test(v) ? 'blur en @keyframes' : null) });
    else if (/^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/.test(sinPref)) {
      const toks = v.split(/[\s/]+/).filter(Boolean);
      const ok = toks.length && toks.every((x) => /^var\(--an-radio-[\w-]+\)$/.test(x) || /^0(?:px|rem|em|%)?$/.test(x) || /^inherit$/i.test(x) || x === '50%');
      const excep = base === 'cuestionario.css' && v === '1px';
      add(off, 'border-radius', `${prop}: ${v}`, { permitido: ok ? 'radio permitido' : (excep ? 'excepción 1a (cuestionario.css 1px)' : null) });
    }
  }

  if (esMarca) for (const h of hall) h.permitido = h.permitido || 'marca.css';
  return hall;
}

function cierra(txt, abre) { // índice justo después del paréntesis que cierra
  let n = 0;
  for (let i = abre; i < txt.length; i++) {
    if (txt[i] === '(') n++;
    else if (txt[i] === ')') { n--; if (n === 0) return i + 1; }
  }
  return Math.min(txt.length, abre + 80);
}

// ---------- archivos a analizar ----------
const archivos = [];
for (const f of fs.readdirSync(raiz).sort()) {
  const p = path.join(raiz, f);
  if (!fs.statSync(p).isFile()) continue;
  if (/\.(html|css|js)$/i.test(f) || f === 'site.webmanifest') archivos.push(f);
}
if (fs.existsSync(path.join(raiz, 'scripts', 'og-tpl.html'))) archivos.push('scripts/og-tpl.html');

let todo = [];
for (const f of archivos) todo = todo.concat(escanea(path.join(raiz, f), f));

// ---------- salida ----------
const TIPOS = ['hex', 'rgba', 'hsl', 'color-fn', 'nombre', 'color-mix', 'gradient', 'box-shadow', 'text-shadow', 'filter', 'backdrop-filter', 'border-radius', 'fuente', 'fuente-sistema'];
console.log(`# Escáner de color — raíz: ${raiz}${estricto ? ' — modo estricto' : ''}`);
console.log(`# Archivos analizados: ${archivos.length}`);
console.log('# archivo:línea\ttipo\ttexto' + (estricto ? '\t[permitido: motivo]' : ''));
todo.sort((a, b) => (a.archivo < b.archivo ? -1 : a.archivo > b.archivo ? 1 : a.linea - b.linea));
const cuentan = (h) => !h.informativo && (!estricto || !h.permitido);
for (const h of todo) {
  if (estricto && h.permitido) continue;
  console.log(`${h.archivo}:${h.linea}\t${h.tipo}\t${h.texto}${h.permitido ? '\t[permitido: ' + h.permitido + ']' : ''}`);
}

const tot = {}, porArch = {};
for (const h of todo) {
  tot[h.tipo] = tot[h.tipo] || { total: 0, permitidos: 0, quedan: 0 };
  tot[h.tipo].total++;
  if (h.permitido) tot[h.tipo].permitidos++;
  else if (!h.informativo) tot[h.tipo].quedan++;
  if (cuentan(h)) { porArch[h.archivo] = porArch[h.archivo] || {}; porArch[h.archivo][h.tipo] = (porArch[h.archivo][h.tipo] || 0) + 1; }
}
console.log('\n# RESUMEN POR TIPO' + (estricto ? ' (total · permitidos · fuera de la lista blanca)' : ' (total)'));
for (const t of TIPOS) if (tot[t]) console.log(`  ${t.padEnd(16)} ${String(tot[t].total).padStart(5)}${estricto ? ` · ${String(tot[t].permitidos).padStart(5)} · ${String(tot[t].quedan).padStart(5)}` : ''}`);
console.log('\n# RESUMEN POR ARCHIVO' + (estricto ? ' (solo lo que no está en la lista blanca)' : ''));
for (const f of Object.keys(porArch).sort()) {
  const n = Object.values(porArch[f]).reduce((a, b) => a + b, 0);
  console.log(`  ${f.padEnd(34)} ${String(n).padStart(5)}   ` + Object.entries(porArch[f]).map(([k, v]) => `${k}:${v}`).join(' '));
}
if (estricto) {
  const quedan = todo.filter(cuentan).length;
  console.log(`\n${quedan} literales fuera de la lista blanca`);
  process.exit(quedan ? 1 : 0);
}
