import * as THREE from 'three';
import { Rng } from '../../sim/rng';

const vertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Cheap painted-nebula backdrop: deep gradient + two fbm bands. One pass, no textures.
const fragment = /* glsl */ `
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                 mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                 mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float band = exp(-pow(d.y * 2.4 + 0.35 * sin(d.x * 2.0 + d.z), 2.0) * 1.6);
  float n1 = fbm(d * 3.2);
  float n2 = fbm(d * 6.0 + 11.0);
  vec3 deep = mix(vec3(0.010, 0.012, 0.028), vec3(0.020, 0.018, 0.045), d.y * 0.5 + 0.5);
  vec3 violet = vec3(0.20, 0.10, 0.27) * band * smoothstep(0.35, 0.85, n1);
  vec3 teal = vec3(0.04, 0.15, 0.19) * pow(n2, 3.0) * (0.6 + band);
  vec3 ember = vec3(0.22, 0.12, 0.05) * pow(smoothstep(0.55, 0.95, fbm(d * 2.1 + 3.0)), 2.0) * band;
  gl_FragColor = vec4(deep + violet + teal + ember, 1.0);
}`;

export class Sky {
  readonly group = new THREE.Group();

  constructor() {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(9000, 48, 24),
      new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: THREE.BackSide, depthWrite: false }),
    );
    dome.renderOrder = -2;
    this.group.add(dome);
    this.group.add(this.stars(5200, 1.2, 0.55, 1));
    this.group.add(this.stars(700, 2.2, 0.9, 2));
  }

  private stars(count: number, size: number, brightness: number, seed: number): THREE.Points {
    const rng = new Rng(seed * 7919);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = rng.range(-1, 1), th = rng.range(0, Math.PI * 2), r = 8000;
      const s = Math.sqrt(1 - u * u);
      pos.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
      const warm = rng.next();
      const b = brightness * rng.range(0.4, 1);
      col.set(warm > 0.8 ? [b, b * 0.85, b * 0.65] : warm < 0.3 ? [b * 0.75, b * 0.85, b] : [b, b, b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(
      g,
      new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true }),
    );
    pts.renderOrder = -1;
    return pts;
  }

  /** The sky is infinitely far: it follows the camera. */
  follow(camera: THREE.Camera): void {
    this.group.position.copy(camera.position);
  }
}
