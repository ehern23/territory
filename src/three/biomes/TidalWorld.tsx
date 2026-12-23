"use client";
import { fruitAzimuth } from "../falcon/perches";
import { STEM } from "../flora/fruitSize";
import * as T from "three";
import { useLiveUniforms } from "../useLiveUniforms";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { createRng } from "@/lib/random";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { skin, swimmer } from "../wildlife/coastModels";
import { Flock } from "../wildlife/flyers";
import { setWildTrunks } from "../world/treeIndex";
import { sky, skyUniforms } from "../sky/skyState";
import { GROUND, groundScan, propScans } from "../scans";
import { floraGlobals } from "../flora/floraMaterials";
import { getFbmTexture } from "../world/noiseTexture";
import { buildTreeGeometries } from "../flora/treeMeshes";
import { getFoliageAtlas } from "../flora/foliageAtlas";
import { generateTree, type Branch } from "../flora/generateTree";
import { limbs } from "./biomes";
import { barkParameters } from "../flora/barkMaps";
import { fronds, garden, stilts, propRoots, type Bole } from "./garden";
import { Plankton } from "./Plankton";
import { Channel } from "./Channel";
import { shelf } from "./level";
import type { TreeVisualState } from "../flora/AccountTree";

type Plants = ReturnType<typeof garden>;
function scatter(g: T.BufferGeometry, m: T.Material, plants: Plants, height: number) {
  const mesh = new T.InstancedMesh(g, m, plants.length);
  const o = new T.Object3D();
  plants.forEach(({ x, y, z, h, yaw }, i) => {
    o.position.set(x, y - 0.3, z);
    o.rotation.y = yaw;
    o.scale.setScalar(h / height);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(
      i,
      new T.Color().setRGB(0.75 + 0.23 * Math.sin(yaw), 0.84 + 0.14 * Math.cos(x), 0.72 + 0.16 * Math.cos(yaw)),
    );
  });
  return mesh;
}
function leaves() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.47, color: "#baaf48" });
  // The fragment work needs the blade's own coordinates.
  m.defines = { ...m.defines, USE_UV: "" };
  m.onBeforeCompile = (s) => {
    s.uniforms.clockTime = floraGlobals.uTime;
    s.uniforms.uLightDir = skyUniforms.uLightDir;
    s.uniforms.uShadeDirect = skyUniforms.uShadeDirect;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uLightDir, uShadeDirect;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float rib = abs(vUv.x - 0.5) * 2.0;
 if (vUv.y > 0.0) {
   // Frilled, bitten edges, and the long wrinkles that run off the midrib.
   float frill = 0.86 + 0.13 * sin(vUv.y * 71.0 + vColor.r * 40.0) * sin(vUv.y * 27.0 + 2.0);
   if (rib > frill) discard;
   float wrinkle = sin((vUv.y * 34.0 - rib * 5.0) + 2.0 * sin(vUv.y * 13.0 + vColor.r * 30.0));
   diffuseColor.rgb *= (0.86 + 0.16 * wrinkle) * mix(0.72, 1.08, smoothstep(0.03, 0.2, rib));
   diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 0.88, 0.7), smoothstep(0.55, 1.0, vUv.y));
 }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
 {
   // Kelp is thin and full of pigment: against the sun it glows amber.
   vec3 toLight = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
   float against = 0.25 + 0.75 * pow(max(0.0, dot(normalize(-vViewPosition), toLight)), 2.0);
   totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.45) * uShadeDirect * against * (vUv.y > 0.0 ? 0.62 : 0.2);
 }`,
      );
    s.vertexShader =
      // Plants with no fruit leave aStill out, and it reads as 0.
      "uniform float clockTime;\nattribute float aStill;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
 vec3 transformed=position;
 float a=position.y*7.0+clockTime*.74;
 #ifdef USE_INSTANCING
 a+=instanceMatrix[3].x*.06+instanceMatrix[3].z*.02;
 #endif
 transformed.xz+=(1.0-aStill)*position.y*vec2(.042*sin(a)+.055,.038*cos(a*.72));
 `,
      );
  };
  m.customProgramCacheKey = () => "tidal-kelp-v3";
  return m;
}

/** Mangrove wood: bark, stained dark and green up to the reach of the tide. */
function tideWood(color: string) {
  const m = new T.MeshStandardMaterial({ ...barkParameters("oak"), color, roughness: 0.9, envMapIntensity: 0.35, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.tideNoise = { value: getFbmTexture() };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTide;").replace(
      "#include <project_vertex>",
      `#include <project_vertex>
 vec4 tidePos = vec4(transformed, 1.0);
 #ifdef USE_INSTANCING
 tidePos = instanceMatrix * tidePos;
 #endif
 vTide = (modelMatrix * tidePos).xyz;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTide;\nuniform sampler2D tideNoise;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float blot = texture2D(tideNoise, vTide.xz * 0.011 + vTide.y * 0.017).r - 0.5;
 float wet = 1.0 - smoothstep(1.4, 4.6, vTide.y + blot * 6.0);
 float weed = 1.0 - smoothstep(0.2, 2.4, vTide.y + blot * 5.0);
 float barkL = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(barkL) * vec3(1.02, 0.98, 0.9), 0.4) * (0.86 + 0.5 * blot);
 diffuseColor.rgb = mix(diffuseColor.rgb, barkL * vec3(0.42, 0.4, 0.3), wet * 0.8);
 diffuseColor.rgb = mix(diffuseColor.rgb, barkL * vec3(0.4, 0.56, 0.2), weed * 0.7);`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, wet);");
  };
  m.customProgramCacheKey = () => "tidal-wood-v1";
  return m;
}

/** Read the trunk's axis in the roots' own units. */
function boleOf({ points, radii }: Branch, k: number): Bole {
  return (y) => {
    const next = points.findIndex((p) => p.y * k >= y);
    const j = next < 0 ? points.length - 1 : Math.max(1, next);
    const a = points[j - 1];
    const b = points[j];
    const f = T.MathUtils.clamp((y / k - a.y) / Math.max(1e-6, b.y - a.y), 0, 1);
    return { x: T.MathUtils.lerp(a.x, b.x, f) * k, z: T.MathUtils.lerp(a.z, b.z, f) * k, r: T.MathUtils.lerp(radii[j - 1], radii[j], f) * k };
  };
}

/**
 * Kelp blades part in front of each fruit, like a curtain: whatever hangs in
 * a short passage from it toward the side it is looked at from is pushed to the passage's sides,
 * and the current is calmer there, so it does not carry them back across.
 */
export function partFronds(geometry: T.BufferGeometry, fruit: { hang: T.Vector3; azimuth: number }[], height: number) {
  const p = geometry.getAttribute("position") as T.BufferAttribute;
  const at = new T.Vector3();
  const on = new T.Vector3();
  const passages = fruit.map(({ hang, azimuth }) => {
    const from = new T.Vector3(hang.x, hang.y - STEM - 1.6, hang.z);
    const out = new T.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth));
    return new T.Line3(from.clone().addScaledVector(out, -2), from.clone().addScaledVector(out, 14));
  });
  const still = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i).multiplyScalar(height);
    for (const passage of passages) {
      passage.closestPointToPoint(at, true, on);
      const far = at.distanceTo(on);
      if (far < 1e-4) at.y += PASSAGE;
      else if (far < PASSAGE) at.sub(on).multiplyScalar(PASSAGE / far).add(on);
      still[i] = Math.max(still[i], 1 - T.MathUtils.smoothstep(far, PASSAGE + 1, PASSAGE + 25));
    }
    p.setXYZ(i, at.x / height, at.y / height, at.z / height);
  }
  geometry.setAttribute("aStill", new T.BufferAttribute(still, 1));
  geometry.computeVertexNormals();
  return geometry;
}
/** Half the passage's width, metres. */
const PASSAGE = 5;

export function Landmark({
  kelp,
  height,
  seed,
  state,
  trunk,
  accountId,
  fruitHang,
}: {
  kelp: boolean;
  height: number;
  seed: number;
  state: React.MutableRefObject<TreeVisualState>;
  trunk: Branch;
  accountId: string;
  fruitHang: Record<string, T.Vector3>;
}) {
  const geometry = useMemo(() => (kelp ? partFronds(fronds(seed, 26, 58, 7), Object.values(fruitHang).map((hang) => ({ hang, azimuth: fruitAzimuth(accountId, hang) })), height) : propRoots(seed, boleOf(trunk, 31 / height))), [kelp, seed, trunk, height, accountId, fruitHang]);
  const material = useMemo(
    () =>
      kelp
        ? leaves()
        : tideWood("#b8a48a"),
    [kelp],
  );
  useFrame(() => {
    const s = state.current;
    if (kelp) material.color.setHSL(0.06 + 0.165 * s.vitality, 0.66, 0.28 + 0.23 * s.vitality);
    material.emissive.copy(material.color).multiplyScalar(s.glow * 0.32);
    if (kelp) material.color.multiplyScalar(1 - s.dim * 0.65);
  });
  return (
    <mesh
      geometry={geometry}
      material={material}
      scale={kelp ? height : height / 31}
      castShadow
      receiveShadow
      raycast={() => undefined}
    />
  );
}
function Banks({ kelp, plants }: { kelp: boolean; plants: Plants }) {
  const meshes = useMemo(() => {
    const list: T.InstancedMesh[] = [];
    for (let i = 0; i < 4; i++) {
      const patch = plants.filter((_, j) => j % 4 === i);
      if (kelp) list.push(scatter(fronds(i + 202, 4, 15), leaves(), patch, 1));
      else {
        const g = buildTreeGeometries(
          generateTree({
            seed: 204 + i,
            height: 30,
            trunkRadius: 1.6,
            limbs: limbs(6),
            spread: 1.55,
            upright: 0.76,
            lean: 2,
            depth: 1,
            cardSize: 6.8,
            leafDensity: 1.4,
            clearBole: 0.21,
          }),
          { lowDetail: true, keep: 0.32, cardScale: 1.48 },
        );
        const wood = tideWood("#a8957c");
        const leaf = new T.MeshLambertMaterial({
          color: ["#7b9c39", "#749548", "#719043", "#5b833e"][i],
          side: T.DoubleSide,
          map: getFoliageAtlas("laurel"),
          alphaTest: 0.43,
        });
        list.push(
          scatter(g.bark, wood, patch, 30),
          scatter(stilts(904 + i), wood, patch, 30),
          scatter(g.foliage, leaf, patch, 30),
        );
      }
    }
    if (kelp) {
      // Kelp needs stone to hold on to; the sand channels between are left clear.
      const scans = propScans();
      if (scans) {
        const { map, normalMap } = scans.rocks[0];
        const stone = new T.MeshStandardMaterial({ map, normalMap, color: "#8f9a80", roughness: 0.95 });
        scans.rocks.forEach(({ geometry }, i) => {
          const rock = geometry.clone();
          rock.computeBoundingBox();
          const size = rock.boundingBox!.getSize(new T.Vector3());
          const mid = rock.boundingBox!.getCenter(new T.Vector3());
          const k = 0.24 / (size.x + size.z);
          rock.translate(-mid.x, -rock.boundingBox!.min.y - size.y * 0.3, -mid.z).scale(k, k, k);
          list.push(scatter(rock, stone, plants.filter((_, j) => j % 15 === i * 2), 1));
        });
      } else {
        const rock = new T.IcosahedronGeometry(1, 1),
          p = rock.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const k = 1 + 0.18 * Math.sin(7 * p.getX(i) + 9 * p.getY(i) + 4 * p.getZ(i));
          p.setXYZ(i, p.getX(i) * 0.12 * k, p.getY(i) * 0.056 * k, p.getZ(i) * 0.087 * k);
        }
        rock.computeVertexNormals();
        list.push(scatter(rock, new T.MeshLambertMaterial({ color: "#3f5241" }), plants, 1));
      }
    }
    return list;
  }, [plants, kelp]);
  useEffect(() => {
    setWildTrunks(kelp ? [] : plants.map((p) => ({ x: p.x, z: p.z, r: p.h * 0.053 })));
    return () => {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
        mesh.dispose();
      }
      setWildTrunks([]);
    };
  }, [meshes, kelp, plants]);
  return (
    <>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} raycast={() => undefined} />
      ))}
    </>
  );
}

function Bed({ kelp, plants }: { kelp: boolean; plants: Plants }) {
  const geometry = useMemo(() => {
    const n = kelp ? 384 : 1,
      g = new T.PlaneGeometry(kelp ? 4400 : 15000, kelp ? 4400 : 15000, n, n).rotateX(-Math.PI / 2),
      p = g.attributes.position;
    if (kelp) for (let i = 0; i < p.count; i++) p.setY(i, shelf(p.getX(i), p.getZ(i)));
    return g;
  }, [kelp]);
  const scan = groundScan();
  const uniforms = useMemo(() => {
    const size = 512,
      mask = new Uint8Array(size * size);
    for (const { x, z, h } of plants) {
      const u = (0.5 + x / 3500) * size,
        v = (0.5 + z / 3500) * size;
      for (let i = Math.floor(u) - 9; i <= u + 9; i++)
        for (let j = Math.floor(v) - 9; j <= v + 9; j++) {
          const k = i + j * size;
          mask[k] = Math.max(mask[k], 255 * Math.max(0, 1 - (Math.hypot(i - u, j - v) * 6) / h));
        }
    }
    const tex = new T.DataTexture(mask, size, size, T.RedFormat);
    tex.magFilter = tex.minFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return {
      shade: { value: tex },
      fb: { value: getFbmTexture() },
      tm: floraGlobals.uTime,
      light: { value: sky.lightDir },
      horizon: { value: sky.horizon },
      night: { value: 0 },
      sun: { value: sky.lightColor },
      ...(scan && { ground: { value: scan.color }, groundN: { value: scan.normal }, mean: { value: scan.mean } }),
    };
  }, [plants, scan]);
  useFrame(() => {
    uniforms.night.value = sky.night;
  });
  useEffect(() => () => uniforms.shade.value.dispose(), [uniforms]);
  const materialArgs = useLiveUniforms(uniforms);
  return (
    <>
      {!kelp && <Channel shade={uniforms.shade.value} />}
      <mesh position-y={kelp ? 0 : -6} geometry={geometry} raycast={() => undefined}>
        <shaderMaterial
          args={materialArgs}
          vertexShader={`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`}
          fragmentShader={`
 varying vec3 p;uniform sampler2D shade,fb;uniform vec3 light,horizon,sun;uniform float night,tm;
${
  scan
    ? ` uniform mediump sampler2DArray ground,groundN;uniform float mean[${Object.keys(GROUND).length}];
 // Scanned bed, two turns of it at unrelated sizes, lit by the sun overhead.
 vec3 bed(float layer,vec2 q,float metres){
   vec2 a=q/metres,b=mat2(.8,.6,-.6,.8)*q/(metres*3.7);
   vec3 c=mix(texture(ground,vec3(a,layer)).rgb,texture(ground,vec3(b,layer)).rgb,.45)/mean[int(layer)];
   vec2 t=(texture(groundN,vec3(a,layer)).xy+texture(groundN,vec3(b,layer)).xy-1.)*1.3;
   return c*(.35+.8*max(0.,dot(normalize(vec3(t.x,1.,-t.y)),light)));
 }`
    : ""
}
 float n(vec2 q){return texture2D(fb,q).r;}
 void main(){
 vec2 q=p.xz;vec3 eye=normalize(cameraPosition-p);
 float s=texture2D(shade,.5+q/3500.).r;
 float cloud=n(q*.0007),grain=n(q*.027),sand=n(q*.004);
 vec3 c;
 ${
   kelp
     ? `
 float a=n(q*.002+tm*.0009),b=n(q*.0027-tm*.0012);
 float caustic=pow(max(0.,1.-abs(a-b)),24.);
 c=mix(vec3(.033,.071,.054),vec3(.46,.44,.29),smoothstep(.29,.78,cloud*.6+sand*.32+grain*.16));
${scan ? ` float stony=smoothstep(.46,.66,sand*.7+grain*.3+.35*s);
 c=mix(c*1.05*bed(${GROUND.sand}.,q,9.),vec3(.17,.19,.13)*bed(${GROUND.pebbles}.,q,6.5),stony);` : ""}
 c*= (.7+grain*.48+.65*caustic)*(1.-.73*s);
 `
     : `
 float caustic=pow(max(0.,1.-abs(n(q*.003+tm*.003)-n(q*.004-tm*.002))),28.);
 c=mix(vec3(.016,.09,.066),vec3(.16,.36,.26),cloud*.65+sand*.25+grain*.16);
${scan ? ` c=mix(c,vec3(.13,.135,.075),.55)*bed(${GROUND.mud}.,q,8.);` : ""}
 c*= (.57+.6*grain+.25*caustic)*(1.-.8*s);
 `
 }
 gl_FragColor=vec4(c*(1.-.88*night),1.);
 }`}
        />
      </mesh>
    </>
  );
}
// Six shoals. Shared orbit, individual formation offsets, a local startle response.
function Shoals({ count }: { count: number }) {
  const ref = useRef<T.InstancedMesh>(null);
  const state = useMemo(() => {
    const r = createRng(820);
    return Array.from({ length: count }, (_, i) => ({
      group: i % 6,
      offset: new T.Vector3(r.gauss() * 18, r.gauss() * 5, r.gauss() * 10),
      avoid: new T.Vector3(),
      scale: r.range(0.65, 1.52),
    }));
  }, [count]);
  const o = useMemo(() => new T.Object3D(), []),
    a = useMemo(() => new T.Vector3(), []);
  const fish = useMemo(() => {
    const g = swimmer(false);
    const m = skin("fish");
    m.color.set("#e4b66b");
    return { g, m };
  }, []);
  useFrame(({ camera }, dt) => {
    const m = ref.current;
    if (!m) return;
    const t = floraGlobals.uTime.value;
    state.forEach(({ group: k, offset, avoid, scale }, i) => {
      const phase = k * 2.4 + t * (0.104 + k * 0.008);
      o.position
        .set(
          320 * Math.sin(k * 1.5) + 110 * Math.cos(phase),
          28 + 16 * k + 8 * Math.sin(phase),
          260 * Math.cos(k * 1.3) - 160 + 110 * Math.sin(phase),
        )
        .add(offset);
      a.subVectors(o.position, camera.position);
      a.setLength(Math.max(0, 38 - a.length()));
      avoid.lerp(a, 1 - Math.exp(-dt * 4));
      o.position.add(avoid);
      o.rotation.y = -phase + 0.14 * Math.sin(i + t * 2);
      o.scale.setScalar(scale);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[fish.g, fish.m, count]} frustumCulled={false} raycast={() => undefined} />;
}
const center = new T.Vector3(55, 0, -135);
export function TidalWorld({ kelp }: { kelp: boolean }) {
  const lite = useTerritoryStore((s) => s.isTouch),
    abundance = useWildlifeStore((s) => s.abundance);
  const plants = useMemo(() => garden(kelp).filter((_, i) => !lite || i % 2 === 0), [kelp, lite]);
  return (
    <>
      {kelp && <Plankton />}
      <Bed kelp={kelp} plants={plants} />
      <Banks kelp={kelp} plants={plants} />
      {abundance > 0 &&
        (kelp ? (
          <Shoals count={Math.ceil(420 * abundance)} />
        ) : (
          <Flock
            kind="eagle"
            seed={41}
            center={center}
            radius={240}
            height={69}
            count={Math.ceil(12 * abundance)}
            scale={3.4}
            spread={46}
          />
        ))}
    </>
  );
}
