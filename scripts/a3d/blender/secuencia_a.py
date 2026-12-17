# -*- coding: utf-8 -*-
"""Secuencias de la «A» para pasarlas con el scroll (pasos 4 y 4b). Blender 5.x, Cycles (OptiX, CUDA o CPU), look A de logo_a_estudio.py.

La camara y la luz no se mueven. Secuencias (PNG RGBA, fondo transparente, la sombra va en el alfa):
  s0  entrada (solo con --inicio tres-cuartos): de frente (giro 0) a tres cuartos (23 grados), N0 fotogramas
  s1  una vuelta entera desde la pose de inicio, N1 fotogramas uniformes en angulo. La «A» gira rigida: el pie no se
      mueve respecto al cuerpo y el hueco del corte queda abierto (se ve el fondo)
  s2  el cuerpo atracado sin el pie: «a» sin pie en la escena, «b» con el pie invisible pero dando sombra
  s3  el pie solo, en vuelo (cuerpo y suelo invisibles a la camara, siguen dando luz y sombra): con inicio de frente da
      una vuelta entera sobre su eje vertical y acaba mirando a la camara; con tres cuartos, de su pose a mirar a la camara
--inicio frente|tres-cuartos: la pose de reposo (f = 0 y la «A» atracada). De frente no hay s0 (s0: []) y el giro es 0.
Uso:
  blender -b --factory-startup --python secuencia_a.py -- --out <carpeta> [--inicio frente] [--sec s0,s1,s2,s3] [--n0 24] [--n1 192]
          [--n3 32] [--modo previa|final] [--muestras N] [--umbral 0.01] [--escala 100] [--semilla 7] [--solo s1:80,81,82]
          [--sufijo _b] [--dispositivo optix|cuda|cpu]
Escribe <carpeta>/<sec>/<sec>-NNN.png y <carpeta>/encuadre.json (medidas en px del marco a escala 100). De cada fotograma
de s1 apunta ademas pie_rel (el pie respecto al cuerpo: x, y, z en m y giros en rad; tiene que ser siempre el mismo),
hueco (el poligono del hueco del corte por el que se ve el fondo, en px del marco) y libre (parte de ese poligono que
de verdad deja ver el fondo: el resto lo tapa otra parte de la «A» que pasa por detras o por delante).
"""
import bpy, sys, os, json, time, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import logo_a_estudio as L   # noqa: E402

GIRO = L.GIRO_Y                       # pose de reposo: 23 grados
PIE_C = Vector(((200 - 690) * L.S, 0.0, (1030 - 930) * L.S))   # centro del pie en el rig
BARRIDO = 50.0                                             # grados de guinada a cada lado en S3
HUECO = [(250, 630), (480, 630), (370, 830), (140, 830)]        # el hueco del corte, en el dibujo (entre el cuerpo y el pie)
SUBE = 0.02                            # el pie se levanta 2 cm al girar hacia la camara (no roza el suelo)
MARGEN = 32                            # px de aire alrededor del alfa (la cola de la sombra se funde ahi)
MULT = 20                              # los recortes van en multiplos de 20 px del marco (exactos a 1200 y a 640)


def theta(f):                          # giro con el scroll (grados): una vuelta entre f 0 y 1, lenta al empezar y al acabar
    return 180.0 * (1.0 - math.cos(math.pi * min(max(f, 0.0), 1.0)))


def f_de(ang):                         # la inversa: en que f toca cada angulo
    return math.acos(1.0 - min(max(ang, 0.0), 360.0) / 180.0) / math.pi


def recorta(suj, rec):                 # interseccion de dos poligonos convexos (Sutherland-Hodgman)
    def area(p):
        return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2
    if area(rec) < 0:
        rec = rec[::-1]
    out = list(suj)
    for i in range(len(rec)):
        a, b = rec[i], rec[(i + 1) % len(rec)]
        den = lambda q: (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
        ent, out = out, []
        for j in range(len(ent)):
            p, q = ent[j], ent[(j + 1) % len(ent)]
            dp, dq = den(p), den(q)
            if dp >= 0:
                out.append(p)
            if (dp >= 0) != (dq >= 0):
                k = dp / (dp - dq)
                out.append((p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k))
        if not out:
            return []
    return out if abs(area(out)) > 0.5 else []


def dispositivo(sc, cual):             # optix | cuda | cpu ('' = lo que dejo logo_a_estudio: CUDA si hay)
    if not cual:
        return "CUDA" if sc.cycles.device == 'GPU' else "CPU"
    if cual == "cpu":
        sc.cycles.device = 'CPU'
        return "CPU"
    prefs = bpy.context.preferences.addons['cycles'].preferences
    tipo = cual.upper()
    prefs.compute_device_type = tipo
    try:
        prefs.refresh_devices()
    except Exception:
        prefs.get_devices()
    usados = []
    for d in prefs.devices:
        d.use = (d.type == tipo)
        if d.use:
            usados.append(d.name)
    if not usados:
        raise RuntimeError("no hay dispositivo %s" % tipo)
    sc.cycles.device = 'GPU'
    print("[dispositivo] %s: %s" % (tipo, ", ".join(usados)), flush=True)
    return tipo


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    arg = lambda n, d=None: (argv[argv.index(n) + 1] if n in argv else d)
    out = os.path.abspath(arg("--out", "."))
    secs = arg("--sec", "s0,s1,s2,s3,sombra").split(",")
    n0, n1, n3 = int(arg("--n0", "24")), int(arg("--n1", "192")), int(arg("--n3", "25"))
    final = arg("--modo", "previa") == "final"
    muestras = int(arg("--muestras", "384" if final else "24"))
    umbral = float(arg("--umbral", "0.01" if final else "0.05"))
    escala = int(arg("--escala", "100" if final else "50"))
    semilla = int(arg("--semilla", "7"))
    sufijo = arg("--sufijo", "")
    barrido = float(arg("--barrido", str(BARRIDO)))          # grados de guinada a cada lado en S3
    inicio = arg("--inicio", "tres-cuartos")
    if inicio not in ("frente", "tres-cuartos"):
        raise SystemExit("--inicio frente|tres-cuartos")
    frente = inicio == "frente"
    ANG0 = 0.0 if frente else GIRO                              # la pose de reposo
    solo = {}
    if arg("--solo"):
        for trozo in arg("--solo").split(";"):
            k, v = trozo.split(":")
            solo[k] = [int(x) for x in v.split(",")]
    os.makedirs(out, exist_ok=True)

    sc, rig, cam, bg = L.montar()
    with open(os.path.join(AQUI, "resultados.json"), encoding="utf-8") as fh:   # exposicion del look A (la midio logo_a_estudio.py)
        ra = json.load(fh)["variantes"]["A"]
    for lo in bpy.data.collections["Luz_A"].objects:
        lo.data.energy *= ra["factor_exposicion"]
    L.activar("A", bg, ra["mundo_intensidad"])

    cuerpo, pie, suelo = bpy.data.objects["A_cuerpo"], bpy.data.objects["A_pie"], bpy.data.objects["Suelo_atrapasombras"]
    # el pie gira sobre su propio centro: la malla se centra y el objeto se pone en su sitio
    for v in pie.data.vertices:
        v.co -= PIE_C
    pie.location = PIE_C

    sc.cycles.samples = muestras
    sc.cycles.adaptive_threshold = umbral
    sc.cycles.seed = semilla
    sc.cycles.use_animated_seed = False
    sc.render.resolution_percentage = escala
    sc.render.use_persistent_data = True
    sc.render.dither_intensity = 0.0                       # sin tramado: el alfa del fondo queda en 0 limpio
    disp = dispositivo(sc, arg("--dispositivo", ""))
    try:
        sc.cycles.denoising_use_gpu = disp != "CPU"
    except Exception:
        pass
    # Nitidez 4K (fase 2, punto 1): sin desenfoque de movimiento, filtro de pixel mas estrecho (1.0 px; el de serie es 1.5)
    # y OIDN en modo preciso con los pases de albedo y normal, que le dejan el borde del pavo real sin lavar.
    sc.render.use_motion_blur = False
    sc.cycles.filter_width = 1.0
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.denoising_prefilter = 'ACCURATE'
    sc.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    print("[nitidez] motion_blur=%s filter_width=%s denoiser=%s prefilter=%s pases=%s resolucion=%dx%d al %d%%" % (
        sc.render.use_motion_blur, sc.cycles.filter_width, sc.cycles.denoiser, sc.cycles.denoising_prefilter,
        sc.cycles.denoising_input_passes, sc.render.resolution_x * escala // 100, sc.render.resolution_y * escala // 100, escala), flush=True)
    W, H = L.RES
    FPX = cam.data.lens / cam.data.sensor_width * W

    def px(co):
        u = world_to_camera_view(sc, cam, co)
        return u.x * W, (1.0 - u.y) * H, u.z

    def pose(ang):                                         # la «A» entera, rigida: el pie siempre en su sitio
        rig.rotation_euler = (0.0, 0.0, math.radians(ang))
        pie.parent = rig
        pie.matrix_parent_inverse = Matrix.Identity(4)
        pie.location = PIE_C
        pie.rotation_euler = (0.0, 0.0, 0.0)
        pie.scale = (1, 1, 1)
        bpy.context.view_layer.update()

    def pie_rel():                                         # el pie respecto al cuerpo (prueba de que va rigido)
        m = cuerpo.matrix_world.inverted() @ pie.matrix_world
        return [round(v, 7) for v in (*m.to_translation(), *m.to_euler())]

    marco3d = None

    def rayo(x, y):                                        # de la camara por el pixel (x, y) del marco
        nonlocal marco3d
        if marco3d is None:
            marco3d = [cam.matrix_world @ v for v in cam.data.view_frame(scene=sc)]   # arriba dcha, abajo dcha, abajo izda, arriba izda
        _, bd, bi, ai = marco3d
        o = cam.matrix_world.to_translation()
        return o, (bi + (bd - bi) * (x / W) + (ai - bi) * (1.0 - y / H) - o).normalized()

    def hueco():                                           # por donde se ve el fondo a traves del corte, y cuanto queda libre
        caras = [[px(rig.matrix_world @ L.a3d(p, y))[:2] for p in HUECO] for y in (-L.PROF / 2, L.PROF / 2)]
        poli = recorta(caras[0], caras[1])
        if not poli:
            return dict(hueco=[], libre=0.0)
        dg = bpy.context.evaluated_depsgraph_get()
        xs, ys = [p[0] for p in poli], [p[1] for p in poli]
        n = lib = 0
        for i in range(12):
            for j in range(12):
                q = (min(xs) + (max(xs) - min(xs)) * (i + .5) / 12, min(ys) + (max(ys) - min(ys)) * (j + .5) / 12)
                c = sum(1 for k in range(len(poli)) if ((poli[(k + 1) % len(poli)][0] - poli[k][0]) * (q[1] - poli[k][1]) - (poli[(k + 1) % len(poli)][1] - poli[k][1]) * (q[0] - poli[k][0])) >= 0)
                if c not in (0, len(poli)):
                    continue
                n += 1
                o, d = rayo(*q)
                toca = False
                for ob in (cuerpo, pie):
                    mi = ob.matrix_world.inverted()
                    if ob.ray_cast(mi @ o, (mi.to_3x3() @ d).normalized(), depsgraph=dg)[0]:
                        toca = True
                        break
                lib += 0 if toca else 1
        return dict(hueco=[[round(p[0], 1), round(p[1], 1)] for p in poli], libre=round(lib / max(n, 1), 3))

    def ver(c=True, p=True, s=True, pie_esta=True):
        cuerpo.visible_camera, pie.visible_camera, suelo.visible_camera = c, p, s
        pie.hide_render = not pie_esta

    def silueta():
        xs, ys = [], []
        for ob in (cuerpo, pie):
            for v in ob.data.vertices:
                x, y, _ = px(ob.matrix_world @ v.co)
                xs.append(x); ys.append(y)
        return min(xs), min(ys), max(xs), max(ys)

    # ---- encuadre comun ----
    rj = os.path.join(out, "encuadre.json")
    enc = {}
    if os.path.exists(rj):
        with open(rj, encoding="utf-8") as fh:
            enc = json.load(fh)
        if enc.get("inicio", "tres-cuartos") != inicio:        # otro inicio = otro encuadre: no se reutiliza el viejo
            enc = {}
    pose(0.0)
    cx, cy, _ = px(Vector((0.0, 0.0, 0.5)))                    # centro de la caja del dibujo: esta en el eje, no se mueve al girar
    xf, yf, zf = px(Vector((0.0, -L.PROF / 2, 0.5)))           # la cara de delante, de frente
    if frente:
        cx, cy = xf, yf                                        # de frente la referencia es la cara de delante: calca a la «A» plana
    pxu = FPX / zf
    pose(ANG0)
    x0, y0, x1, y1 = silueta()
    alto_caja = 1.06 * pxu
    enc.update(marco=[W, H], mult=MULT, ref=dict(cx=round(cx, 2), cy=round(cy, 2), pxu=round(pxu, 3)),
               fuera=dict(x=round(((x0 + x1) / 2 - cx) / alto_caja, 5), y=round(((y0 + y1) / 2 - cy) / alto_caja, 5)),
               reposo=[round(v, 1) for v in (x0, y0, x1, y1)], giro=ANG0, inicio=inicio)
    enc.pop("separa", None)

    tiempos = []

    def recorte(ruta, umbral_a=2, margen=MARGEN):
        a = L.leer(ruta)[::-1, :, 3]                           # fila 0 = arriba
        h, w = a.shape
        k = W / w
        m = np.zeros_like(a, dtype=bool)
        m[4:-4, 4:-4] = a[4:-4, 4:-4] >= umbral_a / 255     # alfa > 0 (lo de menos de 2/255 se pone a cero al convertir); sin el borde del marco
        for _ in range(2):                                     # sin los pixeles sueltos que deja el filtro de ruido (apertura de 2 px)
            e = m.copy()
            e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]
            m = e
        if not m.any():
            return [0, 0, MULT, MULT], 0
        ys, xs = np.where(m.any(axis=1))[0], np.where(m.any(axis=0))[0]
        xs, ys = (xs[0] - 2, xs[-1] + 2), (ys[0] - 2, ys[-1] + 2)
        bx0 = max(0, int(math.floor((xs[0] * k - margen) / MULT)) * MULT)
        by0 = max(0, int(math.floor((ys[0] * k - margen) / MULT)) * MULT)
        bx1 = min(W, int(math.ceil(((xs[-1] + 1) * k + margen) / MULT)) * MULT)
        by1 = min(int(math.ceil(H / MULT)) * MULT, int(math.ceil(((ys[-1] + 1) * k + margen) / MULT)) * MULT)
        borde = float(max(a[0].max(), a[-1].max(), a[:, 0].max(), a[:, -1].max()))
        return [bx0, by0, bx1 - bx0, min(by1, H) - by0], int(round(borde * 255))

    def saca(sec, i, extra=None, **rec):
        d = os.path.join(out, sec)
        os.makedirs(d, exist_ok=True)
        nombre = "%s-%s%s.png" % (sec, ("%03d" % i) if isinstance(i, int) else i, sufijo)
        ruta = os.path.join(d, nombre)
        if not os.path.exists(ruta) or "--rehacer" in argv:
            sc.render.filepath = ruta
            t = time.time()
            bpy.ops.render.render(write_still=True)
            tiempos.append((sec, i, round(time.time() - t, 2)))
            print("[fotograma] %s %s  %.2f s" % (sec, i, tiempos[-1][2]), flush=True)
        c, borde = recorte(ruta, **rec)
        r = dict(c=c)
        if borde > 1:
            r["borde"] = borde
        if extra:
            r.update(extra)
        return r

    def cuales(sec, n):
        return solo.get(sec, range(n))

    if frente:
        enc["s0"] = []                                         # de frente no hay entrada: la «A» gira con el scroll desde el principio
    elif "s0" in secs:
        ver()
        lista = enc.get("s0", [None] * n0) if not sufijo else [None] * n0
        if len(lista) != n0:
            lista = [None] * n0
        for i in cuales("s0", n0):
            pose(GIRO * i / n0)
            lista[i] = saca("s0", i)
        if not sufijo:
            enc["s0"] = lista
    if "s1" in secs:
        ver(s=False)                                           # v4: sin sombra (el suelo sigue rebotando luz); la sombra va aparte
        lista = enc.get("s1", [None] * n1) if not sufijo else [None] * n1
        if len(lista) != n1:
            lista = [None] * n1
        for i in cuales("s1", n1):
            ang = 360.0 * i / n1
            pose(ANG0 + ang)
            lista[i] = saca("s1", i, dict(pie_rel=pie_rel(), **hueco()))
        if not sufijo:
            enc["s1"] = lista
    if "s2" in secs:
        pose(ANG0)
        ver(p=False, s=False)                                  # v4: una sola pasada, el cuerpo con el pie presente pero sin verse
        a = saca("s2", "a")
        if not sufijo:
            enc["s2"] = dict(a=a)
    if "sombra" in secs:                                       # v4: la sombra de contacto de la pose de reposo, sola
        pose(ANG0)
        ver(c=False, p=False, s=True)
        r = saca("sombra", "a", umbral_a=8, margen=80)        # el recorte, generoso: la mascara radial la funde al convertir
        if not sufijo:
            enc["sombra"] = r
        ver()
    if "s3" in secs:
        pose(ANG0)
        ver(c=False, s=False)
        m0 = pie.matrix_world.copy()
        q0, p0 = m0.to_quaternion(), m0.to_translation()
        lista = enc.get("s3", [None] * n3) if not sufijo else [None] * n3
        if len(lista) != n3:
            lista = [None] * n3
        for i in cuales("s3", n3):
            yaw = -barrido + 2.0 * barrido * i / (n3 - 1)      # v4: barrido de guinada; el del medio es la pose de reposo
            p = p0
            q = q0 @ Quaternion((0.0, 0.0, 1.0), math.radians(yaw))
            pie.matrix_world = Matrix.LocRotScale(p, q, Vector((1, 1, 1)))
            bpy.context.view_layer.update()
            x, y, z = px(pie.matrix_world.to_translation())
            lista[i] = saca("s3", i, dict(pie=[round(x, 2), round(y, 2), round(FPX / z, 3)], yaw=round(yaw, 2)))
        if not sufijo:
            enc["s3"] = lista
        ver()
        pose(ANG0)

    enc["render"] = dict(modo="final" if final else "previa", muestras=muestras, umbral=umbral, escala=escala, semilla=semilla, dispositivo=disp)
    if not sufijo:
        with open(rj, "w", encoding="utf-8", newline="\n") as fh:
            json.dump(enc, fh, ensure_ascii=False, separators=(",", ":"))
    if tiempos:
        ts = [t[2] for t in tiempos]
        print("[tiempos] %s, %d fotogramas, total %.1f s, media %.2f s, primero %.2f s, resto %.2f s" % (
            disp, len(ts), sum(ts), sum(ts) / len(ts), ts[0], (sum(ts[1:]) / max(len(ts) - 1, 1))))
        with open(os.path.join(out, "tiempos%s_%s.json" % (sufijo, "final" if final else "previa")), "w", encoding="utf-8") as fh:
            json.dump(dict(dispositivo=disp, muestras=muestras, umbral=umbral, escala=escala, fotogramas=tiempos), fh)


if __name__ == "__main__":
    main()
