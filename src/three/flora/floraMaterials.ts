import * as THREE from "three";
import { barkScan, type BarkKind } from "../scans";
import { barkParameters } from "./barkMaps";
import { GEN_FOREST_GLSL, genesisUniforms } from "../genesis/genesisState";

/**
 * Flora shaders, built on MeshStandardMaterial so trees keep physically based
 * lighting, fog, shadows and image-based light.
 *
 * Global uniforms (time, wind, sun) are shared by every flora material and
 * advanced once per frame by <FloraClock/>. Per-tree uniforms carry the
 * account's vitality and the state of each scaffold limb (business unit).
 */

export const MAX_LIMBS = 12;

/** QA aid: `?settle=1` snaps eased visuals to their targets (software-rendered screenshots). */
export const floraDebug = {
  settle: typeof window !== "undefined" && new URLSearchParams(window.location.search).has("settle"),
};

/**
 * Touch devices render without MSAA; alpha-to-coverage needs multisampling,
 * so they fall back to a plain alpha cut.
 */
export function supportsAlphaToCoverage() {
  return (
    typeof window !== "undefined" &&
    !window.matchMedia("(pointer: coarse)").matches &&
    !new URLSearchParams(window.location.search).has("lite") &&
    !new URLSearchParams(window.location.search).has("noa2c")
  );
}

export const floraGlobals = {
  uSeasons: {value:new THREE.Vector3()},
  uTime: { value: 0 },
  /** xz = wind direction × strength. */
  uWind: { value: new THREE.Vector3(1.0, 0, 0.35) },
  /** Sun direction in view space (updated per frame). */
  uSunView: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color("#ffd9a8") },
  /**
   * What sunlight does to a leaf (see updateSunlitLeaf): how much of the red,
   * green and blue a lit leaf gives back, relative to its own colour.
   */
  uSunlitLeaf: { value: new THREE.Vector3(1.62, 1.28, 1.02) },
  /** Leaf colour ramp from withered (0) to thriving (1). */
  uPal: {
    value: [
      new THREE.Color("#94582c"),
      new THREE.Color("#c08636"),
      new THREE.Color("#a29a3a"),
      new THREE.Color("#658c3a"),
      new THREE.Color("#487f34"),
    ],
  },
  uSpringColor: { value: new THREE.Color("#b5dc6e") },
  uMossColor: { value: new THREE.Color("#5d6e2c") },
};

export interface TreeUniforms {
  uVitality: { value: number };
  uDim: { value: number };
  uGlow: { value: number };
  uLimbDormant: { value: number[] };
  uLimbSpring: { value: number[] };
  uLimbFocus: { value: number[] };
  /** Genesis: 0 a bare young tree … 1 in full leaf (account trees; their size is the group's scale). */
  uGrow: { value: number };
}

export function createTreeUniforms(vitality = 0.85): TreeUniforms {
  return {
    uVitality: { value: vitality },
    uDim: { value: 0 },
    uGlow: { value: 0 },
    uLimbDormant: { value: new Array(MAX_LIMBS).fill(0) },
    uLimbSpring: { value: new Array(MAX_LIMBS).fill(0) },
    uLimbFocus: { value: new Array(MAX_LIMBS).fill(1) },
    uGrow: { value: 1 },
  };
}

const COMMON_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec3 uWind;
uniform float uVitality;
uniform float uLimbDormant[${MAX_LIMBS}];
uniform float uLimbSpring[${MAX_LIMBS}];
uniform float uLimbFocus[${MAX_LIMBS}];
uniform float uGrow;
${GEN_FOREST_GLSL}

vec3 floraWind(vec3 wp, float flex) {
  float t = uTime;
  float phase = dot(wp.xz, vec2(0.021, 0.017));
  float gust = 0.55 + 0.45 * sin(t * 0.33 + phase * 0.7) * sin(t * 0.19 + 1.3);
  float sway = sin(t * 1.05 + phase * 3.0) * 0.6 + sin(t * 1.83 + phase * 5.0) * 0.25;
  vec3 o = vec3(uWind.x, 0.0, uWind.z) * (gust * 0.9 + sway * 0.55) * flex;
  o.y -= abs(sway) * flex * 0.1 * length(uWind.xz);
  return o;
}

vec3 floraToLocal(vec3 w) {
  #ifdef USE_INSTANCING
    mat3 im = mat3(instanceMatrix);
    return transpose(im) * w / dot(im[0], im[0]);
  #else
    return w;
  #endif
}

vec3 floraWorld(vec3 p) {
  vec4 w = vec4(p, 1.0);
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
  #endif
  return (modelMatrix * w).xyz;
}

/** Genesis: size of a wild (instanced) tree while the forest grows in; 1 afterwards. */
float floraGrow() {
  #ifdef USE_INSTANCING
    return genForestGrow((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz);
  #else
    return 1.0;
  #endif
}

void floraLimb(float limb, out float dormant, out float spring, out float focus) {
  dormant = 0.0;
  spring = 0.0;
  focus = 1.0;
  if (limb > -0.5) {
    int li = int(limb + 0.5);
    dormant = uLimbDormant[li];
    spring = uLimbSpring[li];
    focus = uLimbFocus[li];
  }
}
`;

const FOLIAGE_PARS = /* glsl */ `
${COMMON_VERTEX}
uniform vec3 uSeasons;
uniform vec3 uPal[5];
uniform vec3 uSpringColor;
attribute vec3 aCenter;
attribute vec4 aLeaf;
attribute float aShade;
#ifdef FLORA_COLOR
varying vec3 vLeafTint;
varying float vFocus;
varying float vLeafSnow;
#endif

vec3 leafPalette(float v) {
  float x = clamp(v, 0.0, 1.0) * 4.0;
  int i = int(min(floor(x), 3.0));
  return mix(uPal[i], uPal[i + 1], x - float(i));
}
`;

const FOLIAGE_VERTEX = /* glsl */ `
#include <begin_vertex>
{
  float dormant; float spring; float focus;
  floraLimb(aLeaf.z, dormant, spring, focus);
  float dens = mix(0.24, 1.0, smoothstep(0.06, 0.8, uVitality)) * (1.0 - dormant);
  float keep = 1.0 - smoothstep(dens - 0.1, dens + 0.001, aLeaf.y);
  #ifndef USE_INSTANCING
    // An account tree comes into leaf as it grows, a few leaves at a time.
    keep *= smoothstep(0.3, 1.0, uGrow * 1.3 - aLeaf.x * 0.3);
  #endif
  transformed = aCenter + (transformed - aCenter) * keep;

  #ifdef FLORA_COLOR
    vLeafSnow = 0.0;
    float v = clamp(uVitality + (aLeaf.x - 0.5) * 0.46, 0.0, 1.0);
    vec3 tint = leafPalette(v);
    tint = mix(tint, uSpringColor, spring * (0.55 + 0.45 * aLeaf.x));
    #ifdef WILD_BROADLEAF
      tint *= mix(vec3(1.), vec3(4.1,0.66,0.23), uSeasons.x * (0.58+0.42*aLeaf.x));
      tint *= mix(vec3(1.),vec3(1.16,1.4,0.78),uSeasons.z);
      vLeafSnow = uSeasons.y * smoothstep(-0.35, 0.6, normal.y) * (0.3 + 0.66 * aLeaf.y);
    #else
      // Snow settles on the upper cards of an account tree and leaves the rest
      // showing: its colour is still its health.
      #ifdef USE_INSTANCING
        vLeafSnow = uSeasons.y * smoothstep(-0.2, 0.7, normal.y) * (0.16 + 0.6 * aLeaf.y);
      #else
        vLeafSnow = uSeasons.y * smoothstep(0.35, 0.95, normal.y) * (0.12 + 0.4 * aLeaf.y);
      #endif
    #endif
    vLeafTint = tint * aShade;
    vFocus = focus;
  #endif

  vec3 wc = floraWorld(aCenter);
  vec3 w = floraWind(wc, aLeaf.w);
  float fl = sin(uTime * 4.1 + aLeaf.x * 61.0 + wc.x * 0.3) * 0.5 + sin(uTime * 6.7 + aLeaf.y * 37.0) * 0.3;
  w += normal * fl * 0.06 * length(position - aCenter) * length(uWind.xz);
  transformed += floraToLocal(w);
  transformed *= floraGrow();
}
`;

/** Cards shade by their volume normal on both faces (no back-face flip). */
export const UNFLIPPED_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
normal = normalize(vNormal);
nonPerturbedNormal = normal;
`;

const SHARED_FRAGMENT_PARS = /* glsl */ `
uniform vec3 uSunView;
uniform vec3 uSunColor;
uniform vec3 uSunlitLeaf;
uniform float uDim;
uniform float uGlow;
`;

function quietGrade(focusExpr: string) {
  return /* glsl */ `
  {
    float quiet = max(uDim, 1.0 - ${focusExpr});
    float luma = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
    outgoingLight = mix(outgoingLight, vec3(luma) * vec3(0.78, 0.8, 0.84), quiet * 0.72);
    outgoingLight += diffuseColor.rgb * uGlow;
  }
  #include <opaque_fragment>
  `;
}

/**
 * Distance LOD for instanced backdrop trees: past `near` the detailed tree
 * dithers out over to `far` while its impostor dithers in, so there is no pop.
 */
export interface LodFade {
  near: number;
  far: number;
}

const LOD_VERTEX = /* glsl */ `
#ifdef FLORA_LOD
  vLodDist = distance(cameraPosition, floraWorld(vec3(0.0)));
#endif
`;

const LOD_FRAGMENT = /* glsl */ `
#ifdef FLORA_LOD
  float floraFade = 1.0 - smoothstep(uLodFade.x, uLodFade.y, vLodDist);
  #ifndef ALPHA_TO_COVERAGE
  {
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (ign > floraFade) discard;
  }
  #endif
#endif
`;

/**
 * Alpha test with sharpened alpha-to-coverage. three's stock A2C path maps
 * alpha through smoothstep(cutoff, cutoff + fwidth), so an opaque texel next
 * to a transparent one only gets half coverage. At a distance every leaf is
 * next to a gap, so whole crowns turned into a shimmering 50% stipple. This
 * centres the ramp on the cutoff and keeps it one pixel wide, which keeps
 * crowns solid and leaves only the silhouettes antialiased.
 */
const SHARP_ALPHATEST = /* glsl */ `
#ifdef USE_ALPHATEST
  #ifdef ALPHA_TO_COVERAGE
    diffuseColor.a = clamp((diffuseColor.a - alphaTest) / max(fwidth(diffuseColor.a), 0.0001) + 0.5, 0.0, 1.0);
    #ifdef FLORA_LOD
      // With coverage available the LOD hand-off fades through sub-pixel
      // coverage instead of a screen-space dither.
      diffuseColor.a *= floraFade;
    #endif
    if (diffuseColor.a <= 0.0) discard;
  #else
    if (diffuseColor.a < alphaTest) discard;
  #endif
#endif
`;

const LOD_PARS_V = "#ifdef FLORA_LOD\nvarying float vLodDist;\n#endif";
const LOD_PARS_F = "#ifdef FLORA_LOD\nvarying float vLodDist;\nuniform vec2 uLodFade;\n#endif";

function bindUniforms(shader: THREE.WebGLProgramParametersWithUniforms, tree: TreeUniforms, extra: Record<string, { value: unknown }> = {}) {
  Object.assign(shader.uniforms, floraGlobals, tree, extra, { uGenForest: genesisUniforms.uGenForest });
}

export type Capture = "albedo" | "normal";

/** Runs last, over whatever the lit material worked out. */
const captureOutput = (c?: Capture) =>
  c === "albedo"
    ? "#include <dithering_fragment>\ngl_FragColor = vec4(diffuseColor.rgb, gl_FragColor.a);\n#include <colorspace_fragment>"
    : c === "normal"
      ? "#include <dithering_fragment>\ngl_FragColor = vec4(normal * 0.5 + 0.5, gl_FragColor.a);"
      : "#include <dithering_fragment>";

/** Leaf-card foliage. One per tree (per-tree uniforms), or shared for the backdrop. */
export function createFoliageMaterial(
  atlas: THREE.Texture | null,
  tree: TreeUniforms,
  opts: {
    translucency?: number;
    alphaToCoverage?: boolean;
    lod?: LodFade;
    /** For the impostor atlas: write unlit colour, or the view-space normal, instead of lit colour. */
    capture?: Capture;
    /** How far sunlight turns the lit leaves toward gold, 0-1. Lower on the account trees, whose colour is their health. */
    sunlit?: number;
  } = {},
) {
  const material = new THREE.MeshStandardMaterial({
    map: atlas,
    roughness: 0.78,
    metalness: 0,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
    alphaToCoverage: (opts.alphaToCoverage ?? true) && supportsAlphaToCoverage(),
    envMapIntensity: 0.55,
  });
  const translucency = { value: opts.translucency ?? 0.85 };
  const sunlit = { value: opts.sunlit ?? 1 };
  const atlasSize = { value: new THREE.Vector2(1024, 1024) };
  const lodFade = { value: new THREE.Vector2(opts.lod?.near ?? 0, opts.lod?.far ?? 0) };
  material.onBeforeCompile = (shader) => {
    bindUniforms(shader, tree, { uTranslucency: translucency, uSunlit: sunlit, uAtlasSize: atlasSize, uLodFade: lodFade });
    shader.defines = { ...(shader.defines ?? {}), FLORA_COLOR: "", ...(opts.lod && translucency.value>0.45?{WILD_BROADLEAF:""}:{}), ...(opts.lod ? { FLORA_LOD: "" } : {}) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FOLIAGE_PARS}\n${LOD_PARS_V}`)
      .replace("#include <begin_vertex>", FOLIAGE_VERTEX + LOD_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${SHARED_FRAGMENT_PARS}\n${LOD_PARS_F}\nuniform float uTranslucency;\nuniform float uSunlit;\nuniform vec2 uAtlasSize;\nvarying vec3 vLeafTint;\nvarying float vFocus;\nvarying float vLeafSnow;`,
      )
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${LOD_FRAGMENT}`)
      .replace("#include <alphatest_fragment>", SHARP_ALPHATEST)
      .replace("#include <normal_fragment_begin>", UNFLIPPED_NORMAL)
      // Leaf cards facing the sun would otherwise glint as white speckle.
      .replace(
        "vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;",
        "vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * 0.2;",
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        #ifdef USE_MAP
          vec4 texel = texture2D(map, vMapUv);
          // Keep alpha coverage under minification so distant crowns stay full.
          vec2 tc = vMapUv * uAtlasSize;
          vec2 ddx = dFdx(tc);
          vec2 ddy = dFdy(tc);
          float lod = max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
          texel.a *= 1.0 + lod * 0.45;
          diffuseColor *= texel;
        #endif
        float leafLum = dot(diffuseColor.rgb, vec3(0.33));
        diffuseColor.rgb *= vLeafTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.8, 0.88) * (0.62 + 1.1 * leafLum), vLeafSnow);
        `,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        {
          vec3 V = normalize(vViewPosition);
          float wrap = saturate(0.45 + 0.55 * dot(-V, uSunView));
          float thin = 1.0 - smoothstep(0.15,0.8,dot(diffuseColor.rgb,vec3(0.33)));
          float back = pow(wrap, 5.0) * (0.71 + 0.53 * thin) * (0.66 + 0.34 * abs(dot(normal,V)));
          vec3 lit = uSunlit > 0.0 ? mix(vec3(uSunlitLeaf.y), uSunlitLeaf, uSunlit) : vec3(1.0);
          outgoingLight += reflectedLight.directDiffuse * (lit - 1.0);
          // Light scatters from leaf to leaf, so the shade inside a crown is
          // deep green, never black.
          outgoingLight += reflectedLight.indirectDiffuse * vec3(1.15, 1.3, 0.95) * step(0.01, uSunlit);
          outgoingLight += diffuseColor.rgb * uSunColor * lit * (back * uTranslucency + 0.05);
          #ifndef FLORA_LOD
            // From a few metres a crown is single leaves with the sky behind
            // them, not one shaded mass: they let that light through.
            float close = 1.0 - smoothstep(35.0, 170.0, length(vViewPosition));
            vec3 through = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))) * vec3(1.15, 1.2, 0.42), 0.45);
            outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.3, 0.6, 0.1))) * vec3(0.95, 1.06, 0.6), 0.3 * close);
            outgoingLight += close * (reflectedLight.indirectDiffuse * vec3(1.6, 1.3, 0.9) + through * uSunColor * lit * (0.1 + 0.3 * wrap * wrap));
          #endif
        }
        ${quietGrade("vFocus")}
        `,
      )
      .replace("#include <dithering_fragment>", captureOutput(opts.capture));
  };
  material.customProgramCacheKey = () => `flora-foliage-v13${opts.capture ?? ""}${translucency.value>0.45?"leaf":"needle"}${opts.lod ? "-lod" : ""}`;

  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: atlas,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
  depth.onBeforeCompile = (shader) => {
    bindUniforms(shader, tree);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FOLIAGE_PARS}`)
      .replace("#include <begin_vertex>", FOLIAGE_VERTEX);
  };
  depth.customProgramCacheKey = () => "flora-foliage-depth-v2";

  return { material, depth };
}

const BARK_PARS = /* glsl */ `
${COMMON_VERTEX}
attribute vec2 aBark;
varying float vDormant;
varying float vFocus;
varying float vUp; varying float vSoil; varying vec3 vBarkN; varying float vBarkY;
`;

const BARK_VERTEX = /* glsl */ `
#include <begin_vertex>
{
  float dormant; float spring; float focus;
  floraLimb(aBark.y, dormant, spring, focus);
  vDormant = dormant;
  vFocus = focus;
  vec3 wp = floraWorld(position);
  transformed += floraToLocal(floraWind(wp, aBark.x));
  transformed *= floraGrow();
  vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    n = mat3(instanceMatrix) * n;
  #endif
  vSoil = 1.0 - smoothstep(0.0, 3.8, position.y);
  vBarkY = position.y;
  vBarkN = normalize(mat3(modelMatrix) * n);
  vUp = vBarkN.y;
}
`;

export function createBarkMaterial(
  kind: BarkKind,
  tree: TreeUniforms,
  opts: { color?: THREE.ColorRepresentation; moss?: number; lod?: LodFade; capture?: Capture } = {},
) {
  const material = new THREE.MeshStandardMaterial({
    ...barkParameters(kind),
    color: new THREE.Color(opts.color ?? "#6b5f50"),
    roughness: 0.94,
    metalness: 0,
    normalScale: new THREE.Vector2(1.15, 1.15),
    envMapIntensity: 0.5,
  });
  const mean = { value: barkScan(kind)?.mean ?? new THREE.Color(1, 1, 1) };
  const moss = { value: opts.moss ?? 0.5 };
  const lodFade = { value: new THREE.Vector2(opts.lod?.near ?? 0, opts.lod?.far ?? 0) };
  material.onBeforeCompile = (shader) => {
    bindUniforms(shader, tree, { uMoss: moss, uLodFade: lodFade, uBarkMean: mean });
    if (opts.lod) shader.defines = { ...(shader.defines ?? {}), FLORA_LOD: "" };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BARK_PARS}\n${LOD_PARS_V}`)
      .replace("#include <begin_vertex>", BARK_VERTEX + LOD_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${SHARED_FRAGMENT_PARS}\n${LOD_PARS_F}\nuniform vec3 uMossColor;\nuniform float uMoss;\nuniform vec3 uBarkMean;\nuniform vec3 uSeasons;\nvarying float vDormant;\nvarying float vFocus;\nvarying float vUp; varying float vSoil; varying vec3 vBarkN; varying float vBarkY;`,
      )
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${LOD_FRAGMENT}`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        float barkSnow = 0.0;
        {
          float relief = 0.5;
          float l = 1.0;
          float patches = 0.5;
          #ifdef USE_MAP
            // The scan relative to its own average, over the species' colour:
            // cracks, plates and lichen keep their hue without deciding the tree's.
            vec3 rel = min(texture2D(map, vMapUv).rgb / uBarkMean, vec3(3.0));
            relief = texture2D(normalMap, vNormalMapUv).b;
            // A second, much larger reading breaks up the repeat.
            vec2 broad = vMapUv * vec2(0.23, 0.17) + 0.37;
            float far = dot(texture2D(map, broad).rgb / uBarkMean, vec3(0.33));
            patches = clamp(far * 0.5, 0.0, 1.0);
            l = dot(rel, vec3(0.33));
            diffuseColor.rgb = diffuse * mix(vec3(l), rel, 0.6) * mix(0.44, 0.84, patches);
          #endif
          // Moss keeps to the damp: the foot of the bole, ledges, one side, and up out of the cracks.
          float damp = 0.5 + 0.5 * dot(normalize(vBarkN.xz + 1e-4), vec2(-0.45, -0.89));
          float m = smoothstep(0.45, 1.0, vUp + 0.5 * (patches - 0.5)) * 0.75 + vSoil * (0.35 + 0.65 * damp) * smoothstep(0.3, 0.62, patches + 0.25 * (0.5 - relief));
          m = clamp(m * uMoss * 1.25, 0.0, 0.92);
          diffuseColor.rgb = mix(diffuseColor.rgb, uMossColor * (0.35 + 0.65 * l) * (0.8 + 0.5 * patches), m);
          diffuseColor.rgb *= 1.0 - 0.28 * vSoil;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.75, 1.7, 1.66), vDormant * 0.65);
          // Snow lies along the top of every limb and is driven into the bark on the windward side.
          barkSnow = uSeasons.y * clamp(smoothstep(0.25, 0.62, vUp + (relief - 0.5) * 0.35) + 0.6 * smoothstep(0.86, 1.25, dot(vBarkN, vec3(-0.82, 0.05, -0.57)) + (relief - 0.5) * 0.9 + (patches - 0.5) * 0.5), 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), barkSnow * 0.94);
        }
        `,
      )
      .replace(
        "#include <opaque_fragment>",
        // Past the shadow map a wild trunk would stand in full sun under a closed canopy.
        `#ifdef FLORA_LOD
          outgoingLight -= reflectedLight.directDiffuse * 0.75 * smoothstep(95.0, 150.0, vLodDist) * (1.0 - smoothstep(9.0, 20.0, vBarkY));
        #endif
        ` +
        // Light off the leaves and litter around it keeps shaded bark from collapsing to black.
        `outgoingLight += diffuseColor.rgb * vec3(0.07, 0.075, 0.055);\n${quietGrade("vFocus")}`,
      )
      .replace("#include <dithering_fragment>", captureOutput(opts.capture));
  };
  material.customProgramCacheKey = () => `flora-bark-v7-${kind}${opts.capture ?? ""}${opts.lod ? "-lod" : ""}`;
  return material;
}

const BARK_DEPTH_VERTEX = /* glsl */ `
#include <begin_vertex>
transformed += floraToLocal(floraWind(floraWorld(position), aBark.x));
transformed *= floraGrow();
`;

/**
 * Shadow depth for bark: the same wind sway as the bark itself, so trunk and
 * limb shadows move with the tree instead of staying put.
 */
export function createBarkDepthMaterial(tree: TreeUniforms) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (shader) => {
    bindUniforms(shader, tree);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${COMMON_VERTEX}\nattribute vec2 aBark;`)
      .replace("#include <begin_vertex>", BARK_DEPTH_VERTEX);
  };
  depth.customProgramCacheKey = () => "flora-bark-depth-v2";
  return depth;
}

/**
 * Sunlight on leaves. A leaf is thin: it passes yellow-green and holds back
 * blue, so the lit side of a crown leans olive while its shade keeps the cool
 * of the sky. The lower the sun, the more of its light comes through leaves
 * rather than off them, so crowns brighten and turn gold while bark, rock and
 * feathers do not. Moonlight changes nothing.
 */
const LEAF_HIGH = new THREE.Vector3(1.62, 1.28, 1.02);
const LEAF_LOW = new THREE.Vector3(4.4, 2.6, 1.8);
const LEAF_PLAIN = new THREE.Vector3(1, 1, 1);

export function updateSunlitLeaf(sunElevationDeg: number, night: number, out = floraGlobals.uSunlitLeaf.value) {
  return out.copy(LEAF_LOW).lerp(LEAF_HIGH, THREE.MathUtils.smoothstep(sunElevationDeg, 8, 38)).lerp(LEAF_PLAIN, night);
}

/** Keep the view-space sun direction current for translucency. */
export function updateSunView(sunWorld: THREE.Vector3, camera: THREE.Camera) {
  floraGlobals.uSunView.value.copy(sunWorld).transformDirection(camera.matrixWorldInverse);
}
