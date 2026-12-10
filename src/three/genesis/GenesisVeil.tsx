"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { BlendFunction, Effect } from "postprocessing";
import { genesisUniforms } from "./genesisState";

/**
 * White space. The genesis opens on an empty page, and the page is this: the
 * last step of the grade (after tone mapping, so it is exactly the colour of
 * the loading veil it takes over from) paints the sky and everything beyond a
 * radius of the valley paper white. As the veil lifts the radius runs out to
 * the horizon and the real sky comes through.
 *
 * At rest the uniform is zero and the effect is one comparison per pixel.
 *
 * It reads the scene depth through a sampler of its own rather than asking
 * for it as an effect attribute: a merged pass runs effects that declare
 * attributes first, which would put this before tone mapping and the vignette.
 */

/** The page colour; the loading veil uses the same (globals.css, --genesis-paper). */
export const GENESIS_PAPER = "#f6f4ee";

const FRAG = /* glsl */ `
uniform float uGenVeil;
uniform vec3 uPaper;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec2 uTan;
uniform vec2 uNearFar;
uniform sampler2D uSceneDepth;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uGenVeil <= 0.0005) { outputColor = inputColor; return; }
  float mask = uGenVeil;
  float depth = texture2D(uSceneDepth, uv).r;
  if (depth < 0.9999995) {
    float viewZ = (uNearFar.x * uNearFar.y) / ((uNearFar.y - uNearFar.x) * depth - uNearFar.y);
    vec3 vp = vec3((uv * 2.0 - 1.0) * uTan * -viewZ, viewZ);
    vec3 wp = uCamPos + (uCamWorld * vec4(vp, 0.0)).xyz;
    float edge = 1750.0 + (1.0 - uGenVeil) * 4200.0;
    mask = smoothstep(edge, edge + 620.0, length(wp.xz - vec2(0.0, -120.0))) * smoothstep(0.0, 0.3, uGenVeil);
  }
  outputColor = vec4(mix(inputColor.rgb, uPaper, mask), inputColor.a);
}
`;

class GenesisVeilEffect extends Effect {
  constructor() {
    super("GenesisVeilEffect", FRAG, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map<string, THREE.Uniform>([
        ["uGenVeil", genesisUniforms.uGenVeil as THREE.Uniform],
        ["uPaper", new THREE.Uniform(new THREE.Color(GENESIS_PAPER))],
        ["uCamWorld", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamPos", new THREE.Uniform(new THREE.Vector3())],
        ["uTan", new THREE.Uniform(new THREE.Vector2(1, 1))],
        ["uNearFar", new THREE.Uniform(new THREE.Vector2(1, 9000))],
        ["uSceneDepth", new THREE.Uniform(null)],
      ]),
    });
  }

  /** The composer hands every effect its depth texture; keep it. */
  setDepthTexture(depthTexture: THREE.Texture) {
    this.uniforms.get("uSceneDepth")!.value = depthTexture;
  }
}

export function GenesisVeil() {
  const effect = useMemo(() => new GenesisVeilEffect(), []);
  useFrame(({ camera }) => {
    if (genesisUniforms.uGenVeil.value <= 0) return;
    const u = effect.uniforms;
    (u.get("uCamWorld")!.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u.get("uCamPos")!.value as THREE.Vector3).copy(camera.position);
    const cam = camera as THREE.PerspectiveCamera;
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    (u.get("uTan")!.value as THREE.Vector2).set(t * cam.aspect, t);
    (u.get("uNearFar")!.value as THREE.Vector2).set(cam.near, cam.far);
  });
  return <primitive object={effect} dispose={null} />;
}
