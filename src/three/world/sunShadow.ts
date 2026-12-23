import * as THREE from "three";

/** Until the first shadow pass there is nothing in the sun's way. */
const open = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
open.compareFunction = THREE.LessEqualCompare;

/** The sun's shadow map and the matrix into it, for passes that light the air. */
export const sunShadow = {
  map: { value: open as THREE.Texture },
  matrix: { value: new THREE.Matrix4() },
  light: null as THREE.DirectionalLight | null,
};

/** Point the uniforms at the map just drawn. Call it after the scene has rendered, so map and matrix agree. */
export function readSunShadow() {
  const light = sunShadow.light;
  const depth = light?.castShadow ? light.shadow.map?.depthTexture : null;
  sunShadow.map.value = depth ?? open;
  if (light && depth) sunShadow.matrix.value.copy(light.shadow.matrix);
}
