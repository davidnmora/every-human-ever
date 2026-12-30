import * as THREE from 'three';

// Colours are written to the screen as they are, without colour management.
const srgb = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export const GROUND = srgb('#e4e9e8');
export const INK = srgb('#14252c');
/** The ground by day, and that of the night in which the family story begins and ends. */
const [DAY, NIGHT] = [GROUND.clone(), srgb('#0b161b')];
/** Every drawing shares the one ground. */
export const darken = (night: number) => GROUND.copy(DAY).lerp(NIGHT, night);
export { DAY };

/** In the order of `continents` in population.json. */
export const CONTINENTS = ['#cf4a30', '#dda02b', '#2f7099', '#2b8566', '#7f9a35', '#8a559f'];

const base = CONTINENTS.map(srgb);

/** Shades run from dark to light around the continent's own colour. */
export function countryColour(continent: number, shade: number): THREE.Color {
  const c = base[continent].clone();
  const amount = (shade - 2) * 0.13;
  return amount < 0 ? c.multiplyScalar(1 + amount * 1.1) : c.lerp(new THREE.Color(1, 0.98, 0.92), amount);
}

export const continentColour = (continent: number): THREE.Color => base[continent].clone();
