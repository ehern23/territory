"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { cancelFrame, frame } from "motion/react";
import { measureGlass, sameShapes, setGlassLayerReady, type MeasuredGlass } from "@/components/glass/glassRegistry";

/**
 * Liquid glass, drawn by the renderer (see glass/glassRegistry.ts).
 *
 * Once the scene and its effects are on screen, the finished frame is copied
 * into a texture and blurred into two softer copies at low resolution (cheap:
 * a sixteenth of the pixels at most). Each piece of glass is then drawn over
 * its element from those: the body frosted by mixing the copies, the rim
 * bending the view like the curved edge of a thick slab, with a slight split
 * of colour there and a sheen where it faces the light. The element's own
 * tint, rim highlight and text are DOM and sit on top.
 *
 * Keeping it in step with the DOM: the scene renders in R3F's frame callback,
 * and Motion moves elements in its own, which usually runs later in the same
 * frame. So glass is drawn once after the scene, and again after Motion has
 * written its styles if anything moved, over the scene copy this frame
 * already took. Both land in the same presented frame, so the glass never
 * trails what it sits under.
 */

/** Blur levels in device pixels (approximate Gaussian sigma) that frost mixes between. */
const BLUR_A_PX = 8;
const BLUR_B_PX = 40;

const fullscreenVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** 4-tap box at the source's diagonals: halves the size and smooths in one step. */
const downFrag = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec2 o = uTexel;
    gl_FragColor = 0.25 * (
      texture2D(tSrc, vUv + vec2(-o.x, -o.y)) + texture2D(tSrc, vUv + vec2(o.x, -o.y)) +
      texture2D(tSrc, vUv + vec2(-o.x, o.y)) + texture2D(tSrc, vUv + vec2(o.x, o.y)));
  }
`;

/** One direction of a 13-tap Gaussian. */
const gaussFrag = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uStep;
  uniform float uSigma;
  varying vec2 vUv;
  void main() {
    vec4 acc = vec4(0.0);
    float wsum = 0.0;
    for (int i = -6; i <= 6; i++) {
      float x = float(i);
      float w = exp(-x * x / (2.0 * uSigma * uSigma));
      acc += texture2D(tSrc, vUv + uStep * x) * w;
      wsum += w;
    }
    gl_FragColor = acc / wsum;
  }
`;

const glassVert = /* glsl */ `
  uniform vec4 uRect;   // x, y, w, h in CSS px from the canvas's top left
  uniform float uPad;
  uniform vec2 uView;   // canvas size in CSS px
  varying vec2 vLocal;  // CSS px from the glass centre, y down
  void main() {
    vec2 halfSize = uRect.zw * 0.5 + uPad;
    vec2 centre = uRect.xy + uRect.zw * 0.5;
    vec2 p = centre + vec2(position.x, -position.y) * halfSize;
    vLocal = p - centre;
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }
`;

const sdf = /* glsl */ `
  // Rounded rectangle, negative inside.
  float sdRound(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`;

const glassFrag = /* glsl */ `
  uniform sampler2D tSharp;
  uniform sampler2D tBlurA;
  uniform sampler2D tBlurB;
  uniform vec2 uBuffer;     // drawing buffer in device px
  uniform float uScale;     // device px per CSS px
  uniform vec4 uRect;
  uniform float uRadius;
  uniform float uBevel;
  uniform float uStrength;
  uniform float uFrost;     // device px
  uniform float uSat;
  uniform float uDispersion;
  uniform float uAlpha;
  varying vec2 vLocal;
  ${sdf}

  vec3 frosted(vec2 frag) {
    vec2 uv = frag / uBuffer;
    vec3 s = texture2D(tSharp, uv).rgb;
    vec3 a = texture2D(tBlurA, uv).rgb;
    vec3 b = texture2D(tBlurB, uv).rgb;
    if (uFrost <= ${BLUR_A_PX.toFixed(1)}) return mix(s, a, uFrost / ${BLUR_A_PX.toFixed(1)});
    return mix(a, b, clamp((uFrost - ${BLUR_A_PX.toFixed(1)}) / ${(BLUR_B_PX - BLUR_A_PX).toFixed(1)}, 0.0, 1.0));
  }

  void main() {
    vec2 halfSize = uRect.zw * 0.5;
    float d = sdRound(vLocal, halfSize, uRadius);
    float mask = clamp(0.5 - d * uScale, 0.0, 1.0);
    if (mask <= 0.0) discard;

    // Outward normal of the edge, and how far into the curved rim this pixel is.
    float e = 0.5;
    vec2 n = vec2(
      sdRound(vLocal + vec2(e, 0.0), halfSize, uRadius) - sdRound(vLocal - vec2(e, 0.0), halfSize, uRadius),
      sdRound(vLocal + vec2(0.0, e), halfSize, uRadius) - sdRound(vLocal - vec2(0.0, e), halfSize, uRadius));
    n = length(n) > 1e-4 ? normalize(n) : vec2(0.0);
    float t = clamp(1.0 + d / max(uBevel, 0.001), 0.0, 1.0);
    float k = t * t * (3.0 - 2.0 * t);

    // Near the rim the view is pulled from further inside, as through a thick curved edge.
    float disp = uStrength * 0.5 * k * uScale;
    vec2 off = vec2(-n.x, n.y) * disp; // CSS is y-down, the buffer y-up
    vec2 frag = gl_FragCoord.xy;
    vec3 col;
    col.r = frosted(frag + off * (1.0 + uDispersion)).r;
    col.g = frosted(frag + off).g;
    col.b = frosted(frag + off * (1.0 - uDispersion)).b;

    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uSat) * 1.03;

    // A sheen across the rim, brightest where it faces the light (above, a little left).
    vec2 light = normalize(vec2(-0.45, -1.0));
    col += k * k * (0.35 + 0.65 * max(dot(n, light), 0.0)) * 0.07;

    gl_FragColor = vec4(col, mask * uAlpha);
  }
`;

/** Puts the scene back where glass was drawn earlier in the frame, before redrawing it elsewhere. */
const restoreFrag = /* glsl */ `
  uniform sampler2D tSharp;
  uniform vec2 uBuffer;
  void main() {
    gl_FragColor = vec4(texture2D(tSharp, gl_FragCoord.xy / uBuffer).rgb, 1.0);
  }
`;

const PAD = 2;

function target(w: number, h: number) {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    depthBuffer: false,
    stencilBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
}

class GlassRenderer {
  private sharp: THREE.FramebufferTexture | null = null;
  private rts: THREE.WebGLRenderTarget[] = [];
  private size = new THREE.Vector2();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quadGeo = new THREE.PlaneGeometry(2, 2);
  private quad: THREE.Mesh;
  private down = new THREE.ShaderMaterial({ vertexShader: fullscreenVert, fragmentShader: downFrag, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  private gauss = new THREE.ShaderMaterial({ vertexShader: fullscreenVert, fragmentShader: gaussFrag, uniforms: { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uSigma: { value: 2 } }, depthTest: false, depthWrite: false });
  private glassScene = new THREE.Scene();
  private restoreScene = new THREE.Scene();
  private glassPool: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private restorePool: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private unit = new THREE.PlaneGeometry(2, 2);
  private shared = {
    tSharp: { value: null as THREE.Texture | null },
    tBlurA: { value: null as THREE.Texture | null },
    tBlurB: { value: null as THREE.Texture | null },
    uBuffer: { value: new THREE.Vector2() },
    uScale: { value: 1 },
    uView: { value: new THREE.Vector2() },
  };
  drawn: MeasuredGlass[] = [];

  constructor() {
    this.quad = new THREE.Mesh(this.quadGeo, this.down);
    this.quad.frustumCulled = false;
  }

  private pass(gl: THREE.WebGLRenderer, material: THREE.ShaderMaterial, out: THREE.WebGLRenderTarget) {
    this.quad.material = material;
    gl.setRenderTarget(out);
    gl.render(this.quad, this.camera);
  }

  private ensure(gl: THREE.WebGLRenderer) {
    gl.getDrawingBufferSize(this.size);
    const w = this.size.x;
    const h = this.size.y;
    if (this.sharp && this.sharp.image.width === w && this.sharp.image.height === h) return;
    this.sharp?.dispose();
    this.rts.forEach((rt) => rt.dispose());
    this.sharp = new THREE.FramebufferTexture(w, h);
    this.sharp.minFilter = THREE.LinearFilter;
    this.sharp.magFilter = THREE.LinearFilter;
    this.sharp.generateMipmaps = false;
    const at = (div: number) => target(Math.ceil(w / div), Math.ceil(h / div));
    // 1/2, 1/4, 1/4 (scratch), 1/8, 1/16, 1/16 (scratch)
    this.rts = [at(2), at(4), at(4), at(8), at(16), at(16)];
    this.shared.tSharp.value = this.sharp;
    this.shared.tBlurA.value = this.rts[1].texture;
    this.shared.tBlurB.value = this.rts[4].texture;
    this.shared.uBuffer.value.set(w, h);
  }

  private downsample(gl: THREE.WebGLRenderer, src: THREE.Texture, srcW: number, srcH: number, out: THREE.WebGLRenderTarget) {
    this.down.uniforms.tSrc.value = src;
    this.down.uniforms.uTexel.value.set(1 / srcW, 1 / srcH);
    this.pass(gl, this.down, out);
  }

  private blur(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, scratch: THREE.WebGLRenderTarget, sigma: number) {
    const { width, height } = rt;
    this.gauss.uniforms.uSigma.value = sigma;
    this.gauss.uniforms.tSrc.value = rt.texture;
    this.gauss.uniforms.uStep.value.set(1 / width, 0);
    this.pass(gl, this.gauss, scratch);
    this.gauss.uniforms.tSrc.value = scratch.texture;
    this.gauss.uniforms.uStep.value.set(0, 1 / height);
    this.pass(gl, this.gauss, rt);
  }

  /** Copy the finished frame and build the frosted copies. */
  capture(gl: THREE.WebGLRenderer) {
    this.ensure(gl);
    const [h2, q, qs, e8, s16, s16s] = this.rts;
    const w = this.size.x;
    const h = this.size.y;
    gl.setRenderTarget(null);
    gl.copyFramebufferToTexture(this.sharp!);
    this.downsample(gl, this.sharp!, w, h, h2);
    this.downsample(gl, h2.texture, h2.width, h2.height, q);
    // Blur A: about BLUR_A_PX at full resolution (the box steps contribute a little).
    this.blur(gl, q, qs, Math.max(0.5, (BLUR_A_PX - 2) / 4));
    this.downsample(gl, q.texture, q.width, q.height, e8);
    this.downsample(gl, e8.texture, e8.width, e8.height, s16);
    this.blur(gl, s16, s16s, Math.min(3, BLUR_B_PX / 16));
    gl.setRenderTarget(null);
  }

  private glassMesh(i: number) {
    let m = this.glassPool[i];
    if (!m) {
      const material = new THREE.ShaderMaterial({
        vertexShader: glassVert,
        fragmentShader: glassFrag,
        uniforms: {
          ...this.shared,
          uRect: { value: new THREE.Vector4() },
          uPad: { value: PAD },
          uRadius: { value: 0 },
          uBevel: { value: 0 },
          uStrength: { value: 0 },
          uFrost: { value: 0 },
          uSat: { value: 1 },
          uDispersion: { value: 0 },
          uAlpha: { value: 1 },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      m = new THREE.Mesh(this.unit, material);
      m.frustumCulled = false;
      this.glassPool[i] = m;
    }
    return m;
  }

  private restoreMesh(i: number) {
    let m = this.restorePool[i];
    if (!m) {
      const material = new THREE.ShaderMaterial({
        vertexShader: glassVert,
        fragmentShader: restoreFrag,
        uniforms: { ...this.shared, uRect: { value: new THREE.Vector4() }, uPad: { value: PAD + 1 } },
        depthTest: false,
        depthWrite: false,
      });
      m = new THREE.Mesh(this.unit, material);
      m.frustumCulled = false;
      this.restorePool[i] = m;
    }
    return m;
  }

  private viewport(gl: THREE.WebGLRenderer, canvas: DOMRect) {
    this.shared.uView.value.set(canvas.width, canvas.height);
    this.shared.uScale.value = this.size.x / Math.max(1, canvas.width);
  }

  /** Draw glass under each measured element. With `replace`, first restore the scene where the last glass was. */
  draw(gl: THREE.WebGLRenderer, canvas: DOMRect, glass: MeasuredGlass[], replace: boolean) {
    if (!this.sharp) return;
    this.viewport(gl, canvas);
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(null);
    if (replace && this.drawn.length) {
      this.restoreScene.clear();
      this.drawn.forEach((g, i) => {
        const m = this.restoreMesh(i);
        m.material.uniforms.uRect.value.set(g.x, g.y, g.w, g.h);
        this.restoreScene.add(m);
      });
      gl.render(this.restoreScene, this.camera);
    }
    this.glassScene.clear();
    const scale = this.shared.uScale.value;
    glass.forEach((g, i) => {
      const m = this.glassMesh(i);
      const u = m.material.uniforms;
      const mat = g.entry;
      u.uRect.value.set(g.x, g.y, g.w, g.h);
      u.uRadius.value = g.r;
      u.uBevel.value = Math.min(mat.bevel, g.w / 2, g.h / 2);
      u.uStrength.value = mat.strength;
      u.uFrost.value = mat.frost * scale;
      u.uSat.value = mat.saturate;
      u.uDispersion.value = mat.dispersion;
      u.uAlpha.value = g.alpha;
      this.glassScene.add(m);
    });
    if (glass.length) gl.render(this.glassScene, this.camera);
    gl.autoClear = autoClear;
    this.drawn = glass;
  }

  dispose() {
    this.sharp?.dispose();
    this.rts.forEach((rt) => rt.dispose());
    this.down.dispose();
    this.gauss.dispose();
    this.quadGeo.dispose();
    this.unit.dispose();
    [...this.glassPool, ...this.restorePool].forEach((m) => m.material.dispose());
  }
}

/** Labels over the trees are DOM, between the canvas and the glass: hide the ones a pane of glass covers. */
function hideLabelsUnder(glass: MeasuredGlass[], canvas: DOMRect) {
  const labels = document.querySelectorAll<HTMLElement>(".tree-label, .limb-label");
  const hits: boolean[] = [];
  labels.forEach((el) => {
    let hit = false;
    if (glass.length) {
      const r = el.getBoundingClientRect();
      const x = r.left - canvas.left;
      const y = r.top - canvas.top;
      hit = glass.some((g) => g.alpha > 0.05 && x < g.x + g.w && x + r.width > g.x && y < g.y + g.h && y + r.height > g.y);
    }
    hits.push(hit);
  });
  // All reads first, then writes, so this costs one layout at most.
  labels.forEach((el, i) => {
    if (hits[i] !== el.hasAttribute("data-under-glass")) el.toggleAttribute("data-under-glass", hits[i]);
  });
}

/** Mount inside the Canvas, after the effects. `renderScene` when there is no effect composer to draw the scene. */
export function GlassLayer({ renderScene = false }: { renderScene?: boolean }) {
  const gl = useThree((s) => s.gl);
  const renderer = useMemo(() => new GlassRenderer(), []);
  const state = useMemo(() => ({ frame: -1, captured: -1, tick: 0, failed: false }), []);

  useEffect(() => {
    setGlassLayerReady(true);
    return () => {
      setGlassLayerReady(false);
      renderer.dispose();
    };
  }, [renderer]);

  const frameId = () => (document.timeline?.currentTime as number | null | undefined) ?? performance.now();

  // After Motion has written this frame's styles: if R3F has already drawn the
  // frame and anything moved, redraw the glass where it is now.
  useEffect(() => {
    const redraw = () => {
      const id = frameId();
      if (state.failed || state.frame !== id) return;
      try {
        const canvas = gl.domElement.getBoundingClientRect();
        const glass = measureGlass(canvas);
        if (sameShapes(glass, renderer.drawn)) return;
        // Glass that has only just appeared: nothing is drawn over the scene yet, so the frame can still be copied.
        if (state.captured !== id) {
          renderer.capture(gl);
          state.captured = id;
        }
        renderer.draw(gl, canvas, glass, true);
      } catch (err) {
        console.warn("Glass layer disabled:", err);
        state.failed = true;
        setGlassLayerReady(false);
      }
    };
    frame.postRender(redraw, true);
    return () => cancelFrame(redraw);
  }, [gl, renderer, state]);

  // After the effect composer (priority 1) has put the frame on screen.
  useFrame(({ scene, camera }) => {
    if (renderScene) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
    }
    if (state.failed) return;
    try {
      const id = frameId();
      const canvas = gl.domElement.getBoundingClientRect();
      const glass = measureGlass(canvas);
      if (glass.length) {
        renderer.capture(gl);
        state.captured = id;
        renderer.draw(gl, canvas, glass, false);
      } else renderer.drawn = [];
      state.frame = id;
      if (state.tick++ % 2 === 0) hideLabelsUnder(glass, canvas);
    } catch (err) {
      // Never take the scene down with it: fall back to the CSS glass.
      console.warn("Glass layer disabled:", err);
      state.failed = true;
      setGlassLayerReady(false);
    }
  }, 2);

  return null;
}
