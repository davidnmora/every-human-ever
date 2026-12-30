import * as THREE from 'three';
import type { Box } from '../model/steps.ts';

export type Insets = { top: number; right: number; bottom: number; left: number };

const MAX_ZOOM = 24;

/**
 * The flat view of the map. It frames the given box inside the insets, and the person's own pan and zoom are kept on
 * top of that, relative to the box, so they still hold while the map grows.
 */
export class View {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e4, 1e4);
  unitsPerPixel = 1;
  zoom = 1;
  private panX = 0;
  private panY = 0;
  private width = 1;
  private height = 1;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private box: Box = { x: 0, y: 0, w: 1, h: 1 };
  private fitted = 1;

  resize(width: number, height: number, insets: Insets) {
    Object.assign(this, { width, height, insets });
  }

  /** The free area's width over its height. */
  get aspect() {
    return (this.width - this.insets.left - this.insets.right) / (this.height - this.insets.top - this.insets.bottom);
  }

  /** `shrink` below 1 leaves the map smaller than the space it has. `panned` is how much of the person's own pan counts: a globe stays in the middle. */
  frame(box: Box, shrink: number, panned = 1) {
    this.box = box;
    const w = this.width - this.insets.left - this.insets.right;
    const h = this.height - this.insets.top - this.insets.bottom;
    this.fitted = Math.max(box.w / w, box.h / h) / shrink;
    this.unitsPerPixel = this.fitted / this.zoom;
    const u = this.unitsPerPixel;
    // The box's centre goes to the middle of the free area, not of the screen.
    const cx = box.x + panned * this.panX * box.w - ((this.insets.left - this.insets.right) / 2) * u;
    const cy = box.y + panned * this.panY * box.w + ((this.insets.top - this.insets.bottom) / 2) * u;
    this.camera.position.set(cx, cy, 0);
    this.camera.left = (-this.width / 2) * u;
    this.camera.right = (this.width / 2) * u;
    this.camera.top = (this.height / 2) * u;
    this.camera.bottom = (-this.height / 2) * u;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  toWorld(px: number, py: number): [number, number] {
    const { x, y } = this.camera.position;
    return [x + (px - this.width / 2) * this.unitsPerPixel, y - (py - this.height / 2) * this.unitsPerPixel];
  }

  toScreen(x: number, y: number): [number, number] {
    const c = this.camera.position;
    return [this.width / 2 + (x - c.x) / this.unitsPerPixel, this.height / 2 - (y - c.y) / this.unitsPerPixel];
  }

  pan(dx: number, dy: number) {
    this.panX -= (dx * this.unitsPerPixel) / this.box.w;
    this.panY += (dy * this.unitsPerPixel) / this.box.w;
    this.limit();
  }

  /** Zoom while keeping the point at (px, py) where it is. */
  zoomAt(px: number, py: number, factor: number) {
    const zoom = Math.min(MAX_ZOOM, Math.max(1, this.zoom * factor));
    const x = px - (this.width + this.insets.left - this.insets.right) / 2;
    const y = py - (this.height + this.insets.top - this.insets.bottom) / 2;
    const change = this.fitted / this.zoom - this.fitted / zoom;
    this.panX += (x * change) / this.box.w;
    this.panY -= (y * change) / this.box.w;
    this.zoom = zoom;
    if (zoom === 1) this.panX = this.panY = 0;
    this.limit();
  }

  /** Zoom towards the middle. */
  zoomBy(factor: number) {
    this.zoom = Math.min(MAX_ZOOM, Math.max(1, this.zoom * factor));
  }

  reset() {
    this.zoom = 1;
    this.panX = this.panY = 0;
  }

  get moved() {
    return this.zoom > 1.01 || Math.abs(this.panX) + Math.abs(this.panY) > 0.01;
  }

  private limit() {
    const h = (0.5 * this.box.h) / this.box.w;
    this.panX = Math.min(0.5, Math.max(-0.5, this.panX));
    this.panY = Math.min(h, Math.max(-h, this.panY));
  }
}
