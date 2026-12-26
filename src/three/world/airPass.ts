import * as THREE from "three";
import { MAP_HALF } from "../layout";
import { sky } from "../sky/skyState";
import { CANOPY_GLSL, canopyUniforms, getGroundMap } from "./canopyMap";
import { sunShadow } from "./sunShadow";

/**
 * Light in the air under the trees, as a pass of its own at half size.
 *
 * Walking twenty steps along every ray reads the shadow, canopy, ground and
 * noise maps some hundred times. Done for every pixel of the frame it was the
 * dearest effect on screen (5.5 of 18.5 ms on an Apple M5 at 2329x1388, against
 * about 2 ms at half size), yet
 * mist has no fine detail of its own: the only hard edges in it are those of
 * the things it hangs in front of. So a quarter of the rays are walked, and
 * AerialEffect lays the result over the frame, letting each pixel borrow only
 * from rays that ended about as far away as it did (airAt).
 */

/** One air texel stands for this many frame pixels each way. */
export const AIR_SCALE = 2;

/** Size of the air buffer that covers a frame, odd sizes included. */
export function airSize(width: number, height: number): [number, number] {
  return [Math.max(1, Math.ceil(width / AIR_SCALE)), Math.max(1, Math.ceil(height / AIR_SCALE))];
}

/** For the full-size pass: `readDepth` and `getViewZ` come with the effect composer. */
export const AIR_UPSAMPLE_GLSL = /* glsl */ `
vec4 airAt(vec2 uv, float viewZ) {
  vec2 full = vec2(textureSize(depthBuffer, 0));
  ivec2 last = textureSize(uAir, 0) - 1;
  vec2 q = uv * full / ${AIR_SCALE.toFixed(1)} - 0.5;
  ivec2 base = ivec2(floor(q));
  vec2 f = q - vec2(base);
  vec4 sum = vec4(0.0);
  float weight = 0.0;
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    ivec2 t = clamp(base + ivec2(i, j), ivec2(0), last);
    float z = getViewZ(readDepth((vec2(t * ${AIR_SCALE}) + 0.5) / full));
    vec2 b = mix(1.0 - f, f, vec2(i, j));
    // Share of the distance the two differ by: a leaf takes nothing from the hillside behind it.
    float w = b.x * b.y / (0.02 + abs(z - viewZ) / -viewZ) + 1.0e-5;
    sum += w * texelFetch(uAir, t, 0);
    weight += w;
  }
  return sum / weight;
}
`;

const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
uniform sampler2D uDepth;
uniform float uNear;
uniform float uFar;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec2 uTan;
uniform vec3 uMistColor;
uniform vec3 uLightDir;
uniform float uWater;
uniform float uTime;
uniform sampler2D uNoise;
uniform sampler2D uGround;
uniform vec3 uBeamColor;
uniform float uBeam;
uniform float uPool;
uniform float uSunPower;
uniform float uTidal;
/** Strides per ray, and how far out the trees are solid. */
uniform int uSteps;
uniform float uSolid;
${CANOPY_GLSL}

float groundAt(vec2 xz) { return uTidal > 0.5 ? 0.0 : textureLod(uGround, xz / ${(2 * MAP_HALF).toFixed(1)} + 0.5, 0.0).r; }

uniform highp sampler2DShadow uSunShadow;
uniform mat4 uSunMatrix;

/** How much sun reaches a point in the air. Near the camera the sun's own shadow map knows; past it, open sky between crowns. */
float sunReaches(vec3 p, float h, float along) {
  vec3 q = (uSunMatrix * vec4(p, 1.0)).xyz;
  vec3 e = abs(q - 0.5);
  float inside = 1.0 - smoothstep(0.42, 0.495, max(e.x, max(e.y, e.z)));
  // Over the tide there is no canopy map, and the forest's average is all that is known.
  if (uTidal > 0.5) return inside <= 0.0 ? 0.55 : mix(0.55, texture(uSunShadow, q), inside);
  float far = 1.0 - 0.85 * canopyShade(p.xz + normalize(uLightDir).xz * 14.0, 1.5) * (1.0 - smoothstep(18.0, 60.0, h));
  // Too far off to tell one gap from the next: settle to the forest's average, or whole hillsides hang in stripes.
  far = mix(far, 0.55, smoothstep(180.0, 420.0, along));
  if (inside <= 0.0) return far;
  // Beyond the solid trees stand pictures of trees, which cast nothing into the map: there it knows only the giants.
  float solid = 1.0 - smoothstep(0.62 * uSolid, uSolid, distance(p, uCamPos));
  return mix(far, texture(uSunShadow, q) * mix(far, 1.0, solid), inside);
}

/** Mist stands only this high over the ground, so only this much of a ray is worth walking. */
#define AIR_TOP 85.0
#define AIR_FAR 760.0
#define CLEAR_AIR vec4(0.0, 0.0, 0.0, 1.0)

/**
 * Light in the air under the trees. Walk the ray and add what the mist at
 * each step scatters to the eye: bright where the sun finds a way between the
 * trunks, dim where it doesn't.
 */
vec4 forestAir(vec3 dir, float dist) {
  float here = groundAt(uCamPos.xz);
  float top = here + AIR_TOP;
  float s0 = 0.0;
  float s1 = min(dist, AIR_FAR);
  if (uCamPos.y > top) { if (dir.y >= 0.0) return CLEAR_AIR; s0 = (uCamPos.y - top) / -dir.y; s1 = min(dist, s0 + AIR_FAR); }
  else if (dir.y > 0.0) s1 = min(s1, (top - uCamPos.y) / dir.y);
  if (s1 <= s0) return CLEAR_AIR;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float cosT = dot(dir, normalize(uLightDir));
  // Mist throws light forward, so beams blaze toward the sun and fade away from it.
  float phase = 0.10 + 0.55 * pow(max(0.0, 0.5 + 0.5 * cosT), 4.0) + 1.1 * pow(max(cosT, 0.0), 18.0);
  float through = 1.0;
  vec3 glow = vec3(0.0);
  float span = s1 - s0;
  float bend = uCamPos.y > top ? 1.0 : 1.7;
  float prev = 0.0;
  for (int i = 0; i < uSteps; i++) {
    float next = span * pow(float(i + 1) / float(uSteps), bend);
    float ds = next - prev;
    vec3 p = uCamPos + dir * (s0 + prev + ds * jitter);
    prev = next;
    float h = max(p.y - groundAt(p.xz), 0.0);
    float n = textureLod(uNoise, p.xz * 0.0019 + vec2(uTime * 0.0011, h * 0.0024), 0.0).r;
    float fade = 1.0 - smoothstep(0.55, 1.0, (prev) / AIR_FAR);
    float rho = (uPool * exp(-h / 13.0) * smoothstep(0.32, 0.72, n) + uBeam * 0.0011 * exp(-h / 48.0)) * fade;
    float a = 1.0 - exp(-rho * ds);
    float shade = uTidal > 0.5 ? 0.0 : canopyShade(p.xz, 2.0) * (1.0 - smoothstep(12.0, 50.0, h));
    glow += through * a * (uBeamColor * vec3(1.12, 0.96, 0.74) * uSunPower * phase * sunReaches(p, h, s0 + prev) + uMistColor * mix(0.4, 0.1, shade));
    through *= 1.0 - a;
  }
  return vec4(glow, through);
}

/** Under water the surface is the canopy: ripples let the sun down in blades, and the kelp cuts into them. */
vec3 seaShafts(vec3 dir, float dist) {
  float s1 = min(dist, 380.0);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 l = normalize(uLightDir);
  vec2 slant = l.xz / max(l.y, 0.3);
  float sum = 0.0;
  float prev = 0.0;
  for (int i = 0; i < uSteps; i++) {
    float next = s1 * pow(float(i + 1) / float(uSteps), 1.5);
    float ds = next - prev;
    float s = prev + ds * jitter;
    prev = next;
    vec3 p = uCamPos + dir * s;
    // Where this point's light came in through the surface.
    vec2 q = p.xz + slant * (120.0 - p.y);
    float rip = textureLod(uNoise, q * 0.0052 + uTime * vec2(0.0021, -0.0013), 1.0).r * 0.62 + textureLod(uNoise, q * 0.0113 - uTime * vec2(0.0016, 0.0024), 1.0).r * 0.38;
    // Between the blades of light there is nothing for the kelp to cut.
    if (rip > 0.5) sum += ds * exp(-s * 0.0052) * smoothstep(0.5, 0.68, rip) * sunReaches(p, 0.0, s) * smoothstep(-30.0, 110.0, p.y);
  }
  float toward = 0.45 + 0.9 * pow(max(dot(dir, l), 0.0), 3.0);
  return vec3(0.34, 0.74, 0.66) * uSunPower * uBeam * toward * sum * 0.0034;
}

void main() {
  ivec2 full = textureSize(uDepth, 0);
  // The frame pixel this ray belongs to. airAt reads the same one back.
  ivec2 px = min(ivec2(gl_FragCoord.xy) * ${AIR_SCALE}, full - 1);
  float depth = texelFetch(uDepth, px, 0).r;
  vec2 uv = (vec2(px) + 0.5) / vec2(full);
  float viewZ = uNear * uFar / ((uFar - uNear) * depth - uFar);
  vec3 vp = vec3((uv * 2.0 - 1.0) * uTan * -viewZ, viewZ);
  vec3 dir = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
  float dist = depth >= 0.9999995 ? 1.0e5 : length(vp);
  gl_FragColor = uWater > 0.001 ? vec4(seaShafts(dir, dist), 1.0) : forestAir(dir, dist);
}
`;

/** The view, light and weather the air shares with the effect it belongs to. */
const SHARED = ["uCamWorld", "uCamPos", "uTan", "uMistColor", "uLightDir", "uWater", "uTime", "uNoise"] as const;

export class AirPass {
  readonly uniforms;
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly camera = new THREE.Camera();

  constructor(effect: Map<string, THREE.Uniform>) {
    this.uniforms = {
      uDepth: { value: null as THREE.Texture | null },
      uNear: { value: 1 },
      uFar: { value: 9000 },
      uCanopy: canopyUniforms.uCanopy,
      uCanopyGrown: canopyUniforms.uCanopyGrown,
      uGround: { value: getGroundMap() },
      uSunShadow: sunShadow.map,
      uSunMatrix: sunShadow.matrix,
      uBeamColor: { value: sky.lightColor },
      uBeam: { value: 0 },
      uPool: { value: 0 },
      uSunPower: { value: 0 },
      uTidal: { value: 0 },
      uSteps: { value: 20 },
      uSolid: { value: 150 },
    };
    const shared = Object.fromEntries(SHARED.map((k) => [k, effect.get(k)!]));
    this.material = new THREE.ShaderMaterial({
      name: "AirPass",
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...shared, ...this.uniforms },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
  }

  get texture() {
    return this.target.texture;
  }

  /** Whether there is anything in the air worth walking for. Kelp has its shafts and no mist. */
  get lit() {
    return this.uniforms.uBeam.value > 0.001 || this.uniforms.uPool.value > 0.0001;
  }

  setSize(width: number, height: number) {
    this.target.setSize(...airSize(width, height));
  }

  /** Walk the air for the frame whose depth is in `uDepth`. Returns false, having drawn nothing, when the air is empty. */
  render(renderer: THREE.WebGLRenderer) {
    if (!this.lit || !this.uniforms.uDepth.value) return false;
    renderer.setRenderTarget(this.target);
    renderer.render(this.quad, this.camera);
    return true;
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
