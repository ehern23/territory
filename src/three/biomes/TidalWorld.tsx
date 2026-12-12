"use client";
import * as T from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { createRng } from "@/lib/random";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { Flock } from "../wildlife/flyers";
import { setWildTrunks } from "../world/treeIndex";
import { sky } from "../sky/skyState";
import { floraGlobals } from "../flora/floraMaterials";
import { getFbmTexture } from "../world/noiseTexture";
import { buildTreeGeometries } from "../flora/treeMeshes";
import { getFoliageAtlas } from "../flora/foliageAtlas";
import { generateTree } from "../flora/generateTree";
import { limbs } from "./biomes";
import { fronds, garden, stilts } from "./garden";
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
  m.onBeforeCompile = (s) => {
    s.uniforms.clockTime = floraGlobals.uTime;
    s.vertexShader =
      "uniform float clockTime;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
 vec3 transformed=position;
 float a=position.y*7.0+clockTime*.74;
 #ifdef USE_INSTANCING
 a+=instanceMatrix[3].x*.06+instanceMatrix[3].z*.02;
 #endif
 transformed.xz+=position.y*vec2(.042*sin(a)+.055,.038*cos(a*.72));
 `,
      );
  };
  return m;
}
export function Landmark({
  kelp,
  height,
  seed,
  state,
}: {
  kelp: boolean;
  height: number;
  seed: number;
  state: React.MutableRefObject<TreeVisualState>;
}) {
  const geometry = useMemo(() => (kelp ? fronds(seed, 24, 46) : stilts(seed)), [kelp, seed]);
  const material = useMemo(
    () => (kelp ? leaves() : new T.MeshStandardMaterial({ color: "#635041", side: T.DoubleSide })),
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
      if (kelp) list.push(scatter(fronds(i + 202, 4, 13), leaves(), patch, 1));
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
        const wood = new T.MeshLambertMaterial({ color: "#66503a", side: T.DoubleSide });
        const leaf = new T.MeshLambertMaterial({
          color: ["#7b9c39", "#749548", "#719043", "#5b833e"][i],
          side: T.DoubleSide,
          map: getFoliageAtlas(),
          alphaTest: 0.43,
        });
        list.push(
          scatter(g.bark, wood, patch, 30),
          scatter(stilts(904 + i), wood, patch, 30),
          scatter(g.foliage, leaf, patch, 30),
        );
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
    };
  }, [plants]);
  useFrame(() => {
    uniforms.night.value = sky.night;
  });
  useEffect(() => () => uniforms.shade.value.dispose(), [uniforms]);
  return (
    <mesh geometry={geometry} raycast={() => undefined}>
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`}
        fragmentShader={`
 varying vec3 p;uniform sampler2D shade,fb;uniform vec3 light,horizon,sun;uniform float night,tm;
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
 c*= (.7+grain*.48+.65*caustic)*(1.-.73*s);
 `
     : `
 vec2 wake=q*vec2(.008,.022);
 float a=n(wake+vec2(tm*.001,-tm*.009)),b=n(wake.yx*.44+vec2(tm*.004,0.));
 vec3 normal=normalize(vec3(.22*(a-.5),1.,.32*(b-.5)));
 float f=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
 vec3 r=reflect(-eye,normal);
 float canopy=texture2D(shade,.5+(q+r.xz*min(88.,22./max(.1,r.y)))/3500.).r;
 c=mix(vec3(.013,.085,.067),vec3(.09,.29,.235),smoothstep(.17,.87,cloud+.24*(a-.5)));
 c=mix(c,horizon*(.39+.55*f),.19+.78*f);
 c=mix(c,vec3(.017,.058,.023),smoothstep(.05,.75,canopy)*.86)*(1.-.8*s);
 c+=sun*pow(max(dot(r,light),0.),380.)*2.9*(1.-s);
 `
 }
 gl_FragColor=vec4(c*(1.-.88*night),1.);
 }`}
      />
    </mesh>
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
    const g = new T.SphereGeometry(1, 12, 7).scale(2.6, 0.85, 0.48),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      if (x < -1.64) {
        p.setY(i, p.getY(i) * (x < -2.18 ? 2.9 : 0.39));
        p.setZ(i, p.getZ(i) * 0.25);
      }
    }
    g.computeVertexNormals();
    const m = new T.MeshStandardMaterial({ color: "#91c9cd", metalness: 0.33, roughness: 0.27 });
    m.onBeforeCompile = (s) => {
      s.uniforms.clockTime = floraGlobals.uTime;
      s.vertexShader =
        "uniform float clockTime;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
 vec3 transformed=position;transformed.z+=.42*smoothstep(.1,2.6,-position.x)*sin(clockTime*6.+position.x*1.6+instanceMatrix[3].y);`,
        );
    };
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
      o.rotation.y = -phase - Math.PI / 2 + 0.14 * Math.sin(i + t * 2);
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
