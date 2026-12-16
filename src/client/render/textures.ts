import * as THREE from 'three';
import type { UnitKind } from '../../shared/protocol';
import { KIND_CLIENT } from '../kinds';

const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Soft radial falloff — tinted by the material colour. */
export function glowTexture(): THREE.Texture {
  return canvasTexture('glow', 128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    r.addColorStop(0.6, 'rgba(255,255,255,0.08)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
}

export type IconKind = UnitKind | 'anomaly' | 'anomaly_classified';

const icons = new Map<IconKind, HTMLCanvasElement>();

/** A map glyph, white on a 64-pixel canvas: each kind's own, and the ringed anomaly (the minimap tints them, step 12). */
export function iconCanvas(kind: IconKind): HTMLCanvasElement {
  const hit = icons.get(kind);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  const s = (canvas.width = canvas.height = 64);
  const g = canvas.getContext('2d')!;
  const c = s / 2;
  g.lineWidth = 4;
  g.strokeStyle = 'white';
  g.fillStyle = 'rgba(255,255,255,0.18)';
  const poly = (n: number, r: number, rot: number) => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      const x = c + r * Math.cos(a), y = c + r * Math.sin(a);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
    g.stroke();
  };
  // A ship's icon is its kind's (build order step 11c, Part 1: src/client/kinds/).
  if (kind !== 'anomaly' && kind !== 'anomaly_classified') KIND_CLIENT[kind].icon(g, { c, poly });
  else {
    g.beginPath();
    g.arc(c, c, 22, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c, c, 12, 0, Math.PI * 2);
    g.setLineDash(kind === 'anomaly' ? [5, 5] : []);
    g.stroke();
    if (kind === 'anomaly_classified') {
      g.beginPath();
      g.arc(c, c, 5, 0, Math.PI * 2);
      g.fillStyle = 'white';
      g.fill();
    }
  }
  icons.set(kind, canvas);
  return canvas;
}

/** Map-mode glyphs: each kind's own, and the ringed anomaly. */
export function iconTexture(kind: IconKind): THREE.Texture {
  const key = 'icon:' + kind;
  const hit = cache.get(key);
  if (hit) return hit;
  const t = new THREE.CanvasTexture(iconCanvas(kind));
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}
