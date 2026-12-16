# -*- coding: utf-8 -*-
"""Logo «A» — imagen fija de estudio de producto (Blender 5.x, Cycles CUDA).

Uso (sin interfaz):
  blender -b --factory-startup --python logo_a_estudio.py -- --out <carpeta> [--variantes A,B,C]
          [--muestras 384] [--escala 100] [--previa] [--blend <ruta.blend>]

Para animar: importar este archivo como modulo o abrir el .blend que guarda; el giro se hace
sobre el vacio «A_rig» (rotation_euler.z), las luces de cada variante viven en la coleccion «Luz_<X>».
"""
import bpy, bmesh, sys, os, json, time, math
import numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

# ------------------------------------------------------------------ parametros
S = 0.001                 # 1000 u del SVG = 1 m (altura de la A)
PROF = 0.20               # 20 % de la altura
CANTO = 0.022             # 2,2 % de la altura
SEG = 8
CUERPO = [(580, 30), (800, 30), (1350, 1030), (1120, 1030), (690, 248.18), (480, 630), (250, 630)]
PIE = [(140, 830), (370, 830), (260, 1030), (30, 1030)]
TOKEN = (0x0A / 255, 0x54 / 255, 0x68 / 255)      # #0A5468 sRGB
GIRO_Y = 23.0             # grados (eje vertical; en Blender es Z)
GIRO_X = 5.0              # grados: la camara sube 5 grados y mira hacia abajo
FOCAL = 90.0
DIST = 4.6
RES = (1600, 1230)
# puntos de control en el frente (coordenadas SVG): centro de cada tramo de la cara
PUNTOS = {"centro (pata dcha.)": (998, 600), "vertice": (690, 150), "pata izda.": (436, 500),
          "pie": (200, 930), "pata dcha. abajo": (1180, 930)}

MATERIAL = dict(rugosidad=0.38, ior=1.5, coat=0.15, coat_rugosidad=0.15)
SUELO_ALBEDO = 0.5

# luces: az (0 = lado de la camara, + hacia la derecha), el (elevacion), d (m), tam (m), w (vatios relativos),
# sombra (False = no proyecta sombra: rellenos y contras, para que el suelo solo lleve la sombra de la luz principal)
VARIANTES = {
    "A": dict(nombre="A - suave y uniforme", mundo=0.12, luces=[
        dict(n="clave", az=20, el=50, d=5.0, tam=(4.0, 4.0), w=1000),
        dict(n="relleno", az=-55, el=20, d=5.0, tam=(4.0, 4.0), w=520, sombra=False),
        dict(n="cenital", az=0, el=88, d=4.0, tam=(3.0, 3.0), w=260),
        dict(n="contra", az=-150, el=30, d=4.5, tam=(1.2, 3.0), w=160, sombra=False),
    ]),
    "B": dict(nombre="B - contraste, contra marcada", mundo=0.03, luces=[
        dict(n="clave", az=28, el=52, d=4.5, tam=(2.5, 2.5), w=1000),
        dict(n="contra izda.", az=-138, el=30, d=4.2, tam=(1.2, 3.0), w=220, sombra=False),
        dict(n="contra dcha.", az=150, el=38, d=4.2, tam=(1.2, 3.0), w=260, sombra=False),
        dict(n="relleno", az=-60, el=10, d=5.5, tam=(3.0, 3.0), w=90, sombra=False),
    ]),
    "C": dict(nombre="C - cenital, sombra larga", mundo=0.08, luces=[
        # la cenital entra por detras a la derecha: la sombra cae hacia delante y a la izquierda, dentro del cuadro
        dict(n="cenital trasera", az=150, el=62, d=4.6, tam=(3.0, 2.5), w=1100),
        dict(n="relleno frontal", az=12, el=18, d=6.0, tam=(5.0, 3.0), w=620, sombra=False),
        dict(n="lateral", az=-70, el=25, d=5.0, tam=(2.0, 3.0), w=160, sombra=False),
    ]),
}


# ------------------------------------------------------------------ utilidades de color
def s2l(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lum(rgb):
    r, g, b = [s2l(x) for x in rgb]
    return 0.2126729 * r + 0.7151522 * g + 0.0721750 * b


def lab(rgb):
    r, g, b = [s2l(x) for x in rgb]
    X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b
    Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
    Z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    fx, fy, fz = f(X / 0.95047), f(Y), f(Z / 1.08883)
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))


def de76(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def de2000(l1, l2):
    L1, a1, b1 = l1
    L2, a2, b2 = l2
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    Cm = (C1 + C2) / 2
    G = 0.5 * (1 - math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)))
    a1p, a2p = (1 + G) * a1, (1 + G) * a2
    C1p, C2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1 = math.degrees(math.atan2(b1, a1p)) % 360
    h2 = math.degrees(math.atan2(b2, a2p)) % 360
    dL, dC = L2 - L1, C2p - C1p
    dh = h2 - h1
    if C1p * C2p == 0:
        dh = 0
    elif dh > 180:
        dh -= 360
    elif dh < -180:
        dh += 360
    dH = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dh / 2))
    Lm, Cpm = (L1 + L2) / 2, (C1p + C2p) / 2
    if C1p * C2p == 0:
        hm = h1 + h2
    elif abs(h1 - h2) <= 180:
        hm = (h1 + h2) / 2
    else:
        hm = (h1 + h2 + 360) / 2 if h1 + h2 < 360 else (h1 + h2 - 360) / 2
    T = (1 - 0.17 * math.cos(math.radians(hm - 30)) + 0.24 * math.cos(math.radians(2 * hm))
         + 0.32 * math.cos(math.radians(3 * hm + 6)) - 0.20 * math.cos(math.radians(4 * hm - 63)))
    dth = 30 * math.exp(-(((hm - 275) / 25) ** 2))
    Rc = 2 * math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7))
    Sl = 1 + 0.015 * (Lm - 50) ** 2 / math.sqrt(20 + (Lm - 50) ** 2)
    Sc, Sh = 1 + 0.045 * Cpm, 1 + 0.015 * Cpm * T
    Rt = -math.sin(math.radians(2 * dth)) * Rc
    return math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh))


# ------------------------------------------------------------------ escena
def a3d(p, y):
    return Vector(((p[0] - 690) * S, y, (1030 - p[1]) * S))


def pieza(nombre, pts, mat, padre):
    bm = bmesh.new()
    f = [bm.verts.new(a3d(p, -PROF / 2)) for p in pts]
    b = [bm.verts.new(a3d(p, PROF / 2)) for p in pts]
    bm.faces.new(f)
    bm.faces.new(list(reversed(b)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([f[i], b[i], b[j], f[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # canto: solo las aristas del contorno de las dos tapas. El bisel recorta (no engorda la silueta).
    aristas = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-7]
    bmesh.ops.bevel(bm, geom=aristas, offset=CANTO, offset_type='OFFSET', segments=SEG, profile=0.5,
                    affect='EDGES', clamp_overlap=True)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(35))
    me.materials.append(mat)
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = padre
    wn = ob.modifiers.new("NormalesPonderadas", 'WEIGHTED_NORMAL')
    wn.mode = 'FACE_AREA'
    wn.weight = 100
    wn.keep_sharp = True
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    print("[geo] %s: x %.4f..%.4f  y %.4f..%.4f  z %.4f..%.4f  caras %d" % (
        nombre, min(xs), max(xs), min(ys), max(ys), min(zs), max(zs), len(me.polygons)))
    return ob


def principled(mat):
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for nd in nt.nodes:
        if nd.type == 'BSDF_PRINCIPLED':
            return nd
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bs.outputs[0], out.inputs[0])
    return bs


def fondo_mundo(world):
    try:
        world.use_nodes = True
    except Exception:
        pass
    nt = world.node_tree
    for nd in nt.nodes:
        if nd.type == 'BACKGROUND':
            return nd
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    nt.links.new(bg.outputs[0], out.inputs[0])
    return bg


def montar():
    sc = bpy.context.scene
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)

    # material
    mat = bpy.data.materials.new("PavoReal")
    bs = principled(mat)
    bs.inputs["Base Color"].default_value = (s2l(TOKEN[0]), s2l(TOKEN[1]), s2l(TOKEN[2]), 1.0)
    bs.inputs["Metallic"].default_value = 0.0
    bs.inputs["Roughness"].default_value = MATERIAL["rugosidad"]
    bs.inputs["IOR"].default_value = MATERIAL["ior"]
    bs.inputs["Coat Weight"].default_value = MATERIAL["coat"]
    bs.inputs["Coat Roughness"].default_value = MATERIAL["coat_rugosidad"]

    rig = bpy.data.objects.new("A_rig", None)
    sc.collection.objects.link(rig)
    rig.rotation_euler = (0.0, 0.0, math.radians(GIRO_Y))
    pieza("A_cuerpo", CUERPO, mat, rig)
    pieza("A_pie", PIE, mat, rig)

    # suelo: atrapasombras (blanco, para que el rebote sea el de una pagina blanca)
    ms = bpy.data.materials.new("Suelo")
    b2 = principled(ms)
    b2.inputs["Base Color"].default_value = (SUELO_ALBEDO, SUELO_ALBEDO, SUELO_ALBEDO, 1.0)
    b2.inputs["Roughness"].default_value = 0.9
    me = bpy.data.meshes.new("Suelo")
    me.from_pydata([(-4, -3, 0), (4, -3, 0), (4, 10, 0), (-4, 10, 0)], [], [(0, 1, 2, 3)])
    me.materials.append(ms)
    suelo = bpy.data.objects.new("Suelo_atrapasombras", me)
    sc.collection.objects.link(suelo)
    suelo.is_shadow_catcher = True

    # camara
    cd = bpy.data.cameras.new("Cam")
    cd.lens = FOCAL
    cd.sensor_width = 36.0
    cam = bpy.data.objects.new("Cam", cd)
    sc.collection.objects.link(cam)
    obj = Vector((0.0, 0.0, 0.47))
    e = math.radians(GIRO_X)
    cam.location = obj + DIST * Vector((0.0, -math.cos(e), math.sin(e)))
    cam.rotation_euler = (obj - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam

    # mundo
    w = bpy.data.worlds.new("Estudio")
    sc.world = w
    bg = fondo_mundo(w)
    bg.inputs[0].default_value = (1.0, 1.0, 1.0, 1.0)

    # luces por variante, cada una en su coleccion
    apunta = Vector((0.0, 0.0, 0.5))
    for k, v in VARIANTES.items():
        col = bpy.data.collections.new("Luz_" + k)
        sc.collection.children.link(col)
        for L in v["luces"]:
            ld = bpy.data.lights.new("%s_%s" % (k, L["n"]), 'AREA')
            ld.shape = 'RECTANGLE'
            ld.size, ld.size_y = L["tam"]
            ld.energy = L["w"]
            ld.color = (1.0, 1.0, 1.0)
            ld.use_shadow = L.get("sombra", True)
            lo = bpy.data.objects.new(ld.name, ld)
            col.objects.link(lo)
            az, el = math.radians(L["az"]), math.radians(L["el"])
            lo.location = apunta + L["d"] * Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
            lo.rotation_euler = (apunta - lo.location).to_track_quat('-Z', 'Y').to_euler()
            lo.visible_camera = False

    # render
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'CUDA'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = (d.type == 'CUDA')
        sc.cycles.device = 'GPU'
        print("[gpu] " + ", ".join(d.name for d in prefs.devices if d.use))
    except Exception as ex:
        print("[gpu] sin CUDA, sigo en CPU: %s" % ex)
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.01
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = RES
    sc.display_settings.display_device = 'sRGB'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0.0
    sc.view_settings.gamma = 1.0
    try:
        sc.render.image_settings.media_type = 'IMAGE'
    except Exception:
        pass
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '8'
    sc.render.dither_intensity = 1.0
    return sc, rig, cam, bg


def activar(k, bg, mundo):
    for kk in VARIANTES:
        c = bpy.data.collections["Luz_" + kk]
        c.hide_render = (kk != k)
        c.hide_viewport = (kk != k)
    bg.inputs[1].default_value = mundo


def render(sc, ruta, escala, muestras):
    sc.render.resolution_percentage = escala
    sc.cycles.samples = muestras
    sc.render.filepath = ruta
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return time.time() - t


def leer(ruta):
    img = bpy.data.images.load(ruta, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)     # fila 0 = abajo


def medir(sc, rig, cam, ruta, radio):
    bpy.context.view_layer.update()
    a = leer(ruta)
    h, w = a.shape[:2]
    lt = lab(TOKEN)
    out = {}
    for nombre, p in PUNTOS.items():
        co = rig.matrix_world @ a3d(p, -PROF / 2)
        u = world_to_camera_view(sc, cam, co)
        x, y = int(round(u.x * w)), int(round(u.y * h))
        par = a[y - radio:y + radio + 1, x - radio:x + radio + 1, :3].reshape(-1, 3).mean(axis=0)
        rgb = tuple(float(c) for c in par)
        out[nombre] = dict(px=[x, h - 1 - y], rgb=[int(round(c * 255)) for c in rgb],
                           hex="#%02X%02X%02X" % tuple(int(round(c * 255)) for c in rgb),
                           Y=lum(rgb), dE76=round(de76(lab(rgb), lt), 2), dE00=round(de2000(lab(rgb), lt), 2))
    op = a[..., 3] >= 0.99
    n = int(op.sum())
    quem = int((op & (a[..., :3].min(axis=2) >= 250 / 255)).sum())
    recorte = int((op & (a[..., :3].max(axis=2) >= 254 / 255)).sum())
    return out, dict(px_objeto=n, quemados_blanco_pct=round(100.0 * quem / max(n, 1), 3),
                     canal_recortado_pct=round(100.0 * recorte / max(n, 1), 3),
                     max_rgb=[int(round(float(a[..., i][op].max()) * 255)) for i in range(3)] if n else None)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    arg = lambda n, d=None: (argv[argv.index(n) + 1] if n in argv else d)
    out = os.path.abspath(arg("--out", "."))
    vs = arg("--variantes", "A,B,C").split(",")
    muestras = int(arg("--muestras", "384"))
    previa = "--previa" in argv
    escala = int(arg("--escala", "40" if previa else "100"))
    os.makedirs(out, exist_ok=True)
    sc, rig, cam, bg = montar()
    ytok = lum(TOKEN)
    res = dict(token="#0A5468", material=MATERIAL, suelo_albedo=SUELO_ALBEDO, camara=dict(focal_mm=FOCAL, distancia_m=DIST, giro_y=GIRO_Y, giro_x=GIRO_X),
               muestras=muestras, resolucion=[RES[0] * escala // 100, RES[1] * escala // 100], variantes={})
    # si ya hay resultados de otras variantes (render parcial), se conservan y sus luces quedan con su exposicion
    rj = os.path.join(out, "previa.json" if previa else "resultados.json")
    if os.path.exists(rj):
        with open(rj, encoding="utf-8") as fh:
            previo = json.load(fh).get("variantes", {})
        for k, d in previo.items():
            if k not in vs and k in VARIANTES:
                res["variantes"][k] = d
                col = bpy.data.collections["Luz_" + k]
                for lo in col.objects:
                    lo.data.energy *= d["factor_exposicion"]
                col["mundo_intensidad"] = d["mundo_intensidad"]
    for k in vs:
        v = VARIANTES[k]
        activar(k, bg, v["mundo"])
        # 1) pasada pequena para medir y ajustar la exposicion: el frente tiene que dar la luminancia del token
        tmp = os.path.join(out, "_medida_%s.png" % k)
        render(sc, tmp, 20, 48)
        pts, _ = medir(sc, rig, cam, tmp, 1)
        ymed = sum(p["Y"] for p in pts.values()) / len(pts)
        factor = ytok / ymed
        for lo in bpy.data.collections["Luz_" + k].objects:
            lo.data.energy *= factor
        mundo = v["mundo"] * factor
        bg.inputs[1].default_value = mundo
        bpy.data.collections["Luz_" + k]["mundo_intensidad"] = mundo
        os.remove(tmp)
        # 2) render
        ruta = os.path.join(out, ("previa_%s.png" if previa else "logo-a_%s.png") % k)
        seg = render(sc, ruta, escala, 96 if previa else muestras)
        pts, quem = medir(sc, rig, cam, ruta, 2 if previa else 5)
        res["variantes"][k] = dict(
            nombre=v["nombre"], archivo=ruta, segundos=round(seg, 1), factor_exposicion=round(factor, 4),
            mundo_intensidad=round(mundo, 4),
            luces=[dict(nombre=L["n"], az=L["az"], el=L["el"], dist_m=L["d"], tam_m=list(L["tam"]), sombra=L.get("sombra", True),
                        vatios=round(L["w"] * factor, 1)) for L in v["luces"]],
            frente=pts, dE00_media=round(sum(p["dE00"] for p in pts.values()) / len(pts), 2), brillos=quem)
        c = pts["centro (pata dcha.)"]
        print("[ok] %s  %.1f s  centro %s dE00 %.2f (dE76 %.2f)  media dE00 %.2f  quemados %.3f %%  max %s" % (
            k, seg, c["hex"], c["dE00"], c["dE76"], res["variantes"][k]["dE00_media"],
            quem["quemados_blanco_pct"], quem["max_rgb"]))
    res["variantes"] = dict(sorted(res["variantes"].items()))
    with open(rj, "w", encoding="utf-8") as fh:
        json.dump(res, fh, ensure_ascii=False, indent=1)
    blend = arg("--blend")
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend))


if __name__ == "__main__":
    main()
