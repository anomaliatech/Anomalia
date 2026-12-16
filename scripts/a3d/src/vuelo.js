// El vuelo del pie («levitando»): de unas pocas claves medidas en la página sale una B-spline cúbica uniforme (C2: la
// curvatura no da saltos; sale de la primera clave y llega a la última, las demás tiran de la curva sin que pase por
// ellas) y, de ella, una tabla uniforme en longitud de arco (N muestras): sitio, profundidad respecto al titular (dz,
// en pantallas del túnel: > 0 detrás, < 0 delante), ladeo en las curvas y rumbo horizontal (para elegir el fotograma
// de guiñada). Recorrerla a paso fijo es ir a velocidad constante.
const N = 512, PASOS = 48;
const paso = (t) => t * t * (3 - 2 * t);
const lim = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

function media(v, r) {
  const o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) {
    let s = 0;
    for (let j = -r; j <= r; j++) s += v[Math.max(0, Math.min(v.length - 1, i + j))];
    o[i] = s / (2 * r + 1);
  }
  return o;
}

/**
 * @param {{x:number,y:number,dz?:number}[]} K  claves (las que no traen dz solo dan forma)
 * @param {{ladeo:number,radio:number,entra:number,sale:number}} o  ladeo máximo (rad), radio de giro (px) que lo da, y
 *        los px del principio y del final en que ladeo y rumbo valen 0 (sale y llega en su pose de reposo)
 */
export function traza(K, o) {
  const n = K.length;
  const Q = [K[0], K[0], ...K, K[n - 1], K[n - 1]];      // extremos triples: empieza en la primera clave y acaba en la última
  const fx = [K[0].x], fy = [K[0].y], fs = [0], sK = [];
  for (let j = 0; j + 3 < Q.length; j++) {
    for (let i = 1; i <= PASOS; i++) {
      const t = i / PASOS, t2 = t * t, t3 = t2 * t;
      const b0 = (1 - 3 * t + 3 * t2 - t3) / 6, b1 = (3 * t3 - 6 * t2 + 4) / 6, b2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, b3 = t3 / 6;
      const x = b0 * Q[j].x + b1 * Q[j + 1].x + b2 * Q[j + 2].x + b3 * Q[j + 3].x, y = b0 * Q[j].y + b1 * Q[j + 1].y + b2 * Q[j + 2].y + b3 * Q[j + 3].y;
      const m = fx.length - 1;
      fs.push(fs[m] + Math.hypot(x - fx[m], y - fy[m])); fx.push(x); fy.push(y);
    }
    if (j < n) sK.push(fs[fs.length - 1]);             // el nudo que cae junto a la clave j
  }
  sK[0] = 0; sK[n - 1] = fs[fs.length - 1];
  const L = fs[fs.length - 1], ds = L / (N - 1);
  const X = new Float32Array(N), Y = new Float32Array(N), DZ = new Float32Array(N), ANG = new Float32Array(N), HX = new Float32Array(N);
  const hondos = [];
  K.forEach((k, i) => { if (k.dz !== undefined) hondos.push([sK[i], k.dz]); });
  let m = 0, h = 0;
  for (let i = 0; i < N; i++) {
    const s = ds * i;
    while (m < fs.length - 2 && fs[m + 1] < s) m++;
    const t = lim((s - fs[m]) / (fs[m + 1] - fs[m] || 1));
    X[i] = fx[m] + (fx[m + 1] - fx[m]) * t; Y[i] = fy[m] + (fy[m + 1] - fy[m]) * t;
    while (h < hondos.length - 2 && hondos[h + 1][0] < s) h++;
    const A = hondos[h], B = hondos[h + 1];
    DZ[i] = A[1] + (B[1] - A[1]) * paso(lim((s - A[0]) / (B[0] - A[0] || 1)));
  }
  const th = new Float32Array(N), ka = new Float32Array(N), cx = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a0 = Math.max(0, i - 1), a1 = Math.min(N - 1, i + 1);
    th[i] = Math.atan2(Y[a1] - Y[a0], X[a1] - X[a0]); cx[i] = Math.cos(th[i]);
  }
  for (let i = 0; i < N; i++) {
    const a0 = Math.max(0, i - 1), a1 = Math.min(N - 1, i + 1);
    const d = th[a1] - th[a0];
    ka[i] = Math.atan2(Math.sin(d), Math.cos(d)) / ((a1 - a0) * ds);
  }
  const kS = media(media(ka, 3), 3), hS = media(cx, 4);
  for (let i = 0; i < N; i++) {
    const s = ds * i, fin = paso(lim(s / o.entra)) * paso(lim((L - s) / o.sale));
    ANG[i] = Math.max(-o.ladeo, Math.min(o.ladeo, kS[i] * o.radio * o.ladeo)) * fin;
    HX[i] = hS[i] * fin;
  }
  return { N, L, X, Y, DZ, ANG, HX, sK };
}
