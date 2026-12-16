import * as THREE from 'three';
import { goneFromSpace, type GalaxyInfo, type SectorLayout, type RimSounding, type Sounding, type UnseenView, type Vec3 } from '../../shared/protocol';
import { CameraRig } from '../input/camera';
import type { Frame } from '../store';
import { AnomalyLayer, SignalLayer } from './anomalies';
import { CoverageLayer } from './coverage';
import { coverageOf } from '../coverage';
import type { ViewChoice } from '../ui/framework/settings';
import { GalaxySmudges } from './galaxies';
import { PathLines } from './pathLine';
import type { PathAhead } from '../../sim/pathAhead';
import { LandmarkLayer } from './landmarks';
import { MapOverlay, OrderFx, SpaceGrid, type MoveGizmo } from './overlays';
import { ShipLayer } from './ships';
import { SoundingLayer } from './soundings';
import { Sky } from './skybox';

export interface ViewState {
  selection: Set<string>;
  selectedAnomaly: string | null;
  gizmo: MoveGizmo | null;
  /** Draw the 3D grid in front of the camera. */
  grid: boolean;
  /** Whose coverage is drawn: none, the selected ships and structures, or all (build order step 11g). */
  coverage: ViewChoice;
  /** The other visual aids, each a setting (build order step 11g): the floor grid and stalks, order lines, tethers and beams, trails, bearings, soundings, clock rings. */
  aids: { mapGrid: boolean; orderLines: boolean; tethers: boolean; trails: boolean; bearings: boolean; soundings: boolean; clockRings: boolean };
  /** Lines from each ship to its place while aiming a group move. */
  slotLines: boolean;
  /** How big a cloud's points are drawn, a multiple of their standard size. */
  cloudPointSize: number;
  /** How brightly the map's edge is drawn, a multiple of its standard brightness (0 hides it). */
  edgeBrightness: number;
  /** The Gravimeter's soundings, drawn where each drift was, and the fixes they add up to (build order step 9b). */
  soundings: readonly Sounding[];
  /** The Gravimeter's rim soundings, marked where the rim begins each way (build order step 10b). */
  rimSoundings?: readonly RimSounding[];
  unseen: readonly UnseenView[];
}

/** Owns the renderer and every visual layer. Reads frames; never talks to the server. */
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 20000);
  readonly rig = new CameraRig(this.camera);
  private readonly sky = new Sky();
  private readonly galaxies = new GalaxySmudges();
  private readonly path = new PathLines();
  private readonly ships = new ShipLayer();
  private readonly anomalies = new AnomalyLayer();
  private readonly signals = new SignalLayer();
  private readonly map = new MapOverlay();
  private readonly coverage = new CoverageLayer();
  private readonly orders = new OrderFx();
  private readonly space = new SpaceGrid();
  private readonly landmarks = new LandmarkLayer();
  private readonly soundings = new SoundingLayer();
  private time = 0;
  /** The rim's edge where it is known (the force lab's: setEdge), or null. */
  edge: number | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.add(
      this.sky.group,
      this.galaxies.group,
      this.landmarks.group,
      this.ships.group,
      this.anomalies.group,
      this.signals.group,
      this.map.group,
      this.coverage.group,
      this.space.group,
      this.orders.group,
      this.soundings.group,
      this.path.group,
    );
    const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
    key.position.set(-0.6, 0.5, 0.35);
    const rim = new THREE.DirectionalLight(0x7aa6ff, 0.9);
    rim.position.set(0.7, -0.2, -0.6);
    this.scene.add(key, rim, new THREE.HemisphereLight(0x51608a, 0x120d1c, 0.6));
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setLayout(layout: SectorLayout | null): void {
    this.landmarks.set(layout);
    if (layout) this.setEdge(layout.edge ?? null, layout.radius);
  }

  /** The galaxies, and which is in view: every other one is a smudge in the sky (build order step 10c). */
  setGalaxies(galaxies: readonly GalaxyInfo[], viewId: string): void {
    this.galaxies.set(galaxies, viewId);
  }

  /** The paths ahead drawn now (build order step 10c, Part 5; many since step 11g). */
  setPaths(paths: readonly PathAhead[]): void {
    this.path.set(paths);
  }

  /** Where each galaxy's smudge is drawn, for its label. */
  galaxyLabels(): { id: string; name: string; pos: Vec3 }[] {
    return this.galaxies.labels();
  }

  /**
   * The rim's edge, where it is known: the force lab's (it moves it). The game never sends it (build
   * order step 10a), so no boundary is drawn there, and the camera's reach comes from where sightings
   * arrive instead.
   */
  setEdge(edge: number | null, spawnRadius = 1400): void {
    this.edge = edge;
    this.map.setRadius(edge);
    this.rig.setFarthest(edge ?? 2.5 * spawnRadius);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(frame: Frame, state: ViewState, dt: number): void {
    this.time += dt;
    const id = this.rig.followId;
    const follow = id
      ? (frame.units.find((u) => u.id === id)?.ipos ?? frame.anomalies.find((a) => a.id === id && !goneFromSpace(a))?.pos)
      : undefined;
    if (id && !follow) this.rig.lose('gone');
    this.rig.update(dt, follow ? new THREE.Vector3(...follow) : null);
    this.sky.follow(this.camera);
    this.galaxies.update(this.camera);
    const aids = state.aids;
    this.ships.update(frame.units, state.selection, this.camera, dt, this.time, aids.trails);
    this.anomalies.update(frame.anomalies, state.selectedAnomaly, this.camera, this.time, state.cloudPointSize, aids.clockRings);
    this.signals.group.visible = aids.bearings;
    if (aids.bearings) this.signals.update(frame.signals, frame.units, this.time);
    this.landmarks.update(dt);
    this.map.update(frame.units, frame.anomalies, state.selection, state.selectedAnomaly, this.rig.mapBlend, this.rig.distance, state.edgeBrightness, aids.mapGrid);
    this.coverage.update(coverageOf(frame.units, state.selection, state.coverage), this.rig.mapBlend);
    this.space.update(state.grid, this.rig.target, this.camera, this.rig.distance, this.rig.mapBlend);
    this.orders.update(state.gizmo, frame.units, frame.anomalies, state.selection, this.time, state.slotLines, aids.orderLines, aids.tethers);
    this.soundings.group.visible = aids.soundings;
    if (aids.soundings) this.soundings.update(state.soundings, state.unseen, frame.tick, this.camera, state.rimSoundings);
    this.renderer.render(this.scene, this.camera);
  }

  /** Project a world point to CSS pixels. `visible` is false behind the camera. */
  toScreen(p: Vec3): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(...p).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height, visible: v.z < 1 && v.z > -1 };
  }

  /** Approximate on-screen radius (px) of a sphere of world radius r at p. */
  screenRadius(p: Vec3, r: number): number {
    const d = this.camera.position.distanceTo(new THREE.Vector3(...p));
    const rect = this.canvas.getBoundingClientRect();
    return (r / (d * Math.tan((this.camera.fov * Math.PI) / 360))) * (rect.height / 2);
  }

  /** Intersect the pointer ray with the horizontal plane y = h. */
  /** The ray from the camera through a point on screen. */
  cursorRay(clientX: number, clientY: number): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    return ray.ray;
  }

  rayToPlane(clientX: number, clientY: number, h: number): THREE.Vector3 | null {
    const hit = new THREE.Vector3();
    return this.cursorRay(clientX, clientY).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), hit) ? hit : null;
  }
}
