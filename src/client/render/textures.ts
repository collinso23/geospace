import * as THREE from 'three';
import type { UnitKind } from '../../shared/protocol';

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

/** Map-mode glyphs: hexagon frame, triangle scout, diamond probe, ringed anomaly. */
export function iconTexture(kind: IconKind): THREE.Texture {
  return canvasTexture('icon:' + kind, 64, (g, s) => {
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
    switch (kind) {
      case 'witness_frame':
        poly(6, 22, Math.PI / 6);
        g.beginPath();
        g.arc(c, c, 5, 0, Math.PI * 2);
        g.fillStyle = 'white';
        g.fill();
        break;
      case 'parallax_scout':
        poly(3, 22, -Math.PI / 2);
        break;
      case 'flow_probe':
        poly(4, 22, 0);
        break;
      case 'anchor':
        poly(8, 22, Math.PI / 8);
        g.beginPath();
        g.arc(c, c, 8, 0, Math.PI * 2);
        g.stroke();
        break;
      case 'miner':
        // A ring round a filled heart: the resonator (build order step 11b).
        g.beginPath();
        g.arc(c, c, 20, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(c, c, 7, 0, Math.PI * 2);
        g.fill();
        break;
      case 'gravimeter':
        g.beginPath();
        g.arc(c, c, 20, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(c + 20, c, 4, 0, Math.PI * 2);
        g.fill();
        break;
      case 'mothership':
        // The fleet's home: a square within a square.
        poly(4, 26, Math.PI / 4);
        poly(4, 12, Math.PI / 4);
        break;
      case 'tender':
        poly(6, 22, 0);
        g.beginPath();
        g.moveTo(c - 10, c);
        g.lineTo(c + 10, c);
        g.moveTo(c, c - 10);
        g.lineTo(c, c + 10);
        g.stroke();
        break;
      case 'anomaly':
      case 'anomaly_classified':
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
        break;
    }
  });
}
