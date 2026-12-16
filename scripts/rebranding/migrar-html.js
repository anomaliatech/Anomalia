#!/usr/bin/env node
'use strict';
/*
 * Migra el marcado de una página a la identidad «pavo real». Sin dependencias.
 *
 *   node scripts/rebranding/migrar-html.js archivo1.html [archivo2.html …]
 *
 * Idempotente: pasarlo dos veces no cambia nada la segunda. En cada archivo:
 *   (a) <meta name="theme-color"> → #FFFFFF;
 *   (b) precargas de fuentes: Manrope → Atkinson Hyperlegible Next, Fraunces → Sora; la de Fraunces cursiva se quita;
 *   (c) <link rel="stylesheet" href="/marca.css"> en el sitio del <link> de fonts.css (que se quita);
 *   (d) firma del H1: el <em> recibe class="an-clave"; si el H1 acaba en «.», la última palabra (o el <em> final) y el
 *       punto van en <span class="an-fin">…<span class="an-punto">.</span></span>. El texto del H1 tiene que quedar
 *       idéntico carácter a carácter: si no, ese archivo no se toca;
 *   (e) quita <div class="site-bg" …>…</div> y <div class="hero-motif" …>…</div> (decoración de la identidad anterior);
 *   (f) pie en bloque inverso: <footer class="foot"> → class="foot an-fondo-tinta an-con-marca" + la «A» de fondo
 *       (<span class="an-marca an-marca-ab-der" aria-hidden="true"></span>);
 *   (g) cabecera con la «A» de fondo: la primera <section class="hero…"> recibe an-con-marca y, dentro, vacía,
 *       <span class="an-marca an-marca-ab-der an-marca-sube" aria-hidden="true"></span> (abajo a la derecha; sube al entrar).
 *       Si la cabecera lleva algo opaco que tapa la «A» en el móvil (tarjeta de chat .hero-chat / [data-agchat], recuadro
 *       .resumen —«En corto»—, .calc, un <form> o .empezar-cq), la sección recibe además an-marca-movil-arriba: por
 *       debajo de 1000 px la «A» pasa arriba a la derecha y queda quieta (servicios.css). Idempotente: en una cabecera ya
 *       migrada solo añade esa clase si falta (y cambia an-marca-ar-der por ab-der an-marca-sube).
 * El ritmo de secciones (an-fondo-apoyo) no lo pone el script: depende de cada página.
 * Imprime qué ha cambiado en cada archivo. Código de salida 1 si algún archivo no se pudo migrar.
 */
const fs = require('fs');
const path = require('path');

const archivos = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!archivos.length) {
  console.error('Uso: node scripts/rebranding/migrar-html.js archivo1.html [archivo2.html …]');
  process.exit(2);
}

// Texto visible de un fragmento: sin etiquetas (las entidades se comparan tal cual).
const texto = s => s.replace(/<[^>]*>/g, '');

// Devuelve [inicio, fin) del elemento <tag …> que empieza en `ini`, contando anidados del mismo tipo.
function finDeElemento(html, ini, tag) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  re.lastIndex = ini;
  let prof = 0, m;
  while ((m = re.exec(html))) {
    if (m[1]) { prof--; if (prof === 0) return re.lastIndex; }
    else prof++;
  }
  return -1;
}

// Quita un elemento <div class="NOMBRE" …>…</div> (y el salto de línea y la línea en blanco que deja).
function quitarDiv(html, clase, cambios) {
  let n = 0;
  for (;;) {
    const re = new RegExp(`<div class="${clase}"[^>]*>`, 'i');
    const m = re.exec(html);
    if (!m) break;
    const fin = finDeElemento(html, m.index, 'div');
    if (fin < 0) throw new Error(`no encuentro el cierre de <div class="${clase}">`);
    let a = m.index, b = fin;
    // si ocupa sus propias líneas, se lleva la sangría, el salto y una línea en blanco que quede
    const iniLinea = html.lastIndexOf('\n', a - 1) + 1;
    if (/^[ \t]*$/.test(html.slice(iniLinea, a))) {
      a = iniLinea;
      if (html[b] === '\r') b++;
      if (html[b] === '\n') b++;
      const mb = /^[ \t]*\n/.exec(html.slice(b));
      if (mb && html.slice(Math.max(0, a - 2), a) === '\n\n') b += mb[0].length;
    }
    html = html.slice(0, a) + html.slice(b);
    n++;
  }
  if (n) cambios.push(`(e) quitado${n > 1 ? 's' : ''} ${n} <div class="${clase}">`);
  return html;
}

// (d) firma del H1
function firmarH1(interior) {
  let s = interior;
  // el <em> sin clase recibe la de la palabra clave
  s = s.replace(/<em>/g, '<em class="an-clave">');
  if (/class="an-punto"/.test(s)) return s;          // ya firmado
  if (!/\.\s*$/.test(texto(s))) return s;            // no acaba en punto: solo la palabra clave
  const sinFinal = s.replace(/\s+$/, '');
  const cola = s.slice(sinFinal.length);
  const punto = '<span class="an-punto">.</span>';
  // caso 1: el titular acaba en un <em> seguido del punto
  let m = /(<em class="an-clave">(?:(?!<\/?em\b)[\s\S])*<\/em>)\.$/.exec(sinFinal);
  if (m) return sinFinal.slice(0, m.index) + `<span class="an-fin">${m[1]}${punto}</span>` + cola;
  // caso 2: la última palabra es texto suelto, después de la última etiqueta
  m = /(^|[\s>])([^\s<>]+)\.$/.exec(sinFinal);
  if (m) {
    const ini = m.index + m[1].length;
    return sinFinal.slice(0, ini) + `<span class="an-fin">${m[2]}${punto}</span>` + cola;
  }
  // caso 3: el punto va justo detrás de otra etiqueta (p. ej. </strong>.): solo el punto
  return sinFinal.replace(/\.$/, punto) + cola;
}

let fallos = 0;
for (const arg of archivos) {
  const ruta = path.resolve(arg);
  const nombre = path.basename(ruta);
  let html;
  try { html = fs.readFileSync(ruta, 'utf8'); }
  catch (e) { console.error(`✗ ${arg}: no se puede leer (${e.code || e.message})`); fallos++; continue; }
  const original = html;
  const cambios = [];
  try {
    if (html.includes('\r')) throw new Error('el archivo tiene saltos de línea CRLF: se esperaba LF');

    // (a) theme-color
    html = html.replace(/(<meta name="theme-color" content=")([^"]*)(")/i, (t, a, v, c) => {
      if (v === '#FFFFFF') return t;
      cambios.push(`(a) theme-color ${v} → #FFFFFF`);
      return a + '#FFFFFF' + c;
    });

    // (b) precargas de fuentes
    const pre = [
      ['manrope-latin-normal.woff2', 'atkinson-hyperlegible-next-latin-var.woff2'],
      ['fraunces-latin-normal.woff2', 'sora-latin-var.woff2'],
    ];
    for (const [viejo, nuevo] of pre) {
      if (html.includes(`/assets/fonts/${viejo}`)) {
        html = html.split(`/assets/fonts/${viejo}`).join(`/assets/fonts/${nuevo}`);
        cambios.push(`(b) precarga ${viejo} → ${nuevo}`);
      }
    }
    const reCursiva = /^[ \t]*<link rel="preload" href="\/?assets\/fonts\/fraunces-latin-italic\.woff2"[^>]*>\n/m;
    if (reCursiva.test(html)) { html = html.replace(reCursiva, ''); cambios.push('(b) quitada la precarga de fraunces-latin-italic.woff2'); }

    // (c) marca.css en el sitio de fonts.css (los @font-face van dentro de marca.css: una hoja menos que bloquea)
    {
      const reFonts = /^([ \t]*)<link rel="stylesheet" href="\/?fonts\.css[^"]*">[ \t]*\n/m;
      const tieneMarca = /<link rel="stylesheet" href="\/?marca\.css[?"]/.test(html);
      const m = reFonts.exec(html);
      if (m) {
        html = html.slice(0, m.index) + (tieneMarca ? '' : `${m[1]}<link rel="stylesheet" href="/marca.css">\n`) + html.slice(m.index + m[0].length);
        cambios.push(tieneMarca ? '(c) quitado el <link> de fonts.css' : '(c) <link> de fonts.css → marca.css');
      } else if (!tieneMarca) throw new Error('no encuentro el <link> de fonts.css para poner marca.css en su sitio');
    }

    // (d) firma del H1
    const reH1 = /(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i;
    const mh = reH1.exec(html);
    if (mh) {
      const nuevo = firmarH1(mh[2]);
      if (nuevo !== mh[2]) {
        if (texto(nuevo) !== texto(mh[2])) throw new Error(`la firma cambiaría el texto del H1 («${texto(mh[2])}» → «${texto(nuevo)}»)`);
        html = html.slice(0, mh.index) + mh[1] + nuevo + mh[3] + html.slice(mh.index + mh[0].length);
        cambios.push(`(d) firma del H1: «${texto(mh[2]).trim()}»`);
      }
    }

    // (e) decoración de la identidad anterior
    html = quitarDiv(html, 'site-bg', cambios);
    html = quitarDiv(html, 'hero-motif', cambios);

    // (f) pie en bloque inverso con la «A» de fondo
    html = html.replace(/^([ \t]*)<footer class="foot">[ \t]*\n/m, (t, sang) => {
      cambios.push('(f) pie en bloque inverso (an-fondo-tinta) con la «A» de fondo');
      return `${sang}<footer class="foot an-fondo-tinta an-con-marca">\n${sang}  <span class="an-marca an-marca-ab-der" aria-hidden="true"></span>\n`;
    });

    // (g) cabecera con la «A» de fondo (y la clase de la regla del móvil si algo opaco la tapa)
    {
      const mg = /^([ \t]*)<section class="(hero(?:\s[^"]*)?)">[ \t]*\n/m.exec(html);
      if (mg) {
        const finSec = finDeElemento(html, mg.index, 'section');
        if (finSec < 0) throw new Error('no encuentro el cierre de la <section class="hero">');
        let sec = html.slice(mg.index, finSec);
        const tapa = /\bhero-chat\b|\bdata-agchat\b|class="(?:resumen|calc)[\s"]|<form\b|\bempezar-cq\b/.test(sec);
        let clases = mg[2];
        if (!/\ban-con-marca\b/.test(clases)) {
          clases += ' an-con-marca';
          sec = sec.replace(/^([ \t]*<section class=")[^"]*(">[ \t]*\n)/, `$1${clases}$2`)
                   .replace(/\n/, `\n${mg[1]}  <span class="an-marca an-marca-ab-der an-marca-sube" aria-hidden="true"></span>\n`);
          cambios.push('(g) cabecera con la «A» de fondo (an-con-marca)');
        } else if (/an-marca-ar-der/.test(sec)) {
          sec = sec.replace('an-marca an-marca-ar-der', 'an-marca an-marca-ab-der an-marca-sube');
          cambios.push('(g) «A» de cabecera: an-marca-ar-der → an-marca-ab-der an-marca-sube');
        }
        if (tapa && !/\ban-marca-movil-arriba\b/.test(clases)) {
          sec = sec.replace(/^([ \t]*<section class=")([^"]*)(">)/, '$1$2 an-marca-movil-arriba$3');
          cambios.push('(g) an-marca-movil-arriba (la cabecera lleva algo opaco que tapa la «A» en el móvil)');
        }
        html = html.slice(0, mg.index) + sec + html.slice(finSec);
      }
    }
  } catch (e) {
    console.error(`✗ ${nombre}: ${e.message}. No se ha tocado.`);
    fallos++;
    continue;
  }
  if (html === original) { console.log(`= ${nombre}: sin cambios`); continue; }
  fs.writeFileSync(ruta, html, 'utf8');
  console.log(`✓ ${nombre}:\n  ${cambios.join('\n  ')}`);
}
process.exit(fallos ? 1 : 0);
