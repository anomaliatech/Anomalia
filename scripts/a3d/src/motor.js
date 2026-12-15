// Motor de la «A» 3D de la portada (paso 1: solo la estructura).
// Se compila con `npm run construir --prefix scripts/a3d` a assets/a3d/motor-<huella>.js.
// Lo carga /a3d.js (raíz), y solo en la portada. Aquí van las piezas que usará el paso 2;
// importarlas ya sirve para medir el peso real del paquete.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Shape, ExtrudeGeometry,
  MeshPhysicalMaterial, AmbientLight, DirectionalLight, PMREMGenerator, Points,
  BufferGeometry, Float32BufferAttribute, PointsMaterial, Color, SRGBColorSpace, ACESFilmicToneMapping,
} from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Piezas reservadas para el paso 2 (así el empaquetador no las descarta al medir).
export const piezas = {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Shape, ExtrudeGeometry,
  MeshPhysicalMaterial, AmbientLight, DirectionalLight, PMREMGenerator, Points,
  BufferGeometry, Float32BufferAttribute, PointsMaterial, Color, SRGBColorSpace, ACESFilmicToneMapping,
  SVGLoader, RoomEnvironment, gsap, ScrollTrigger,
};

// El dibujo exacto de la «A» del logo v3 (_BrandKIT/logos/v3/svg/anomalia-isotipo-pavo.svg, viewBox 0 0 1380 1060):
// el cuerpo y el pie, que es el punto cortado de la firma.
export const A_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1380 1060">'
  + '<polygon id="cuerpo" points="580,30 800,30 1350,1030 1120,1030 690,248.18 480,630 250,630"/>'
  + '<polygon id="pie" points="140,830 370,830 260,1030 30,1030"/></svg>';

/** Arranca la escena dentro de `contenedor`. Paso 1: aún no dibuja nada. */
export function iniciar(contenedor, opciones = {}) {
  return { parar() {}, opciones, contenedor };
}
