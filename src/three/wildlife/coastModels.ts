import * as T from "three";
import { ellipsoid as oval, limb, cone, merge } from "./creatureParts";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";

type Point = [number, number, number];
const segment = (a: Point, b: Point, r: number, t: number, c: string) =>
  limb(new T.Vector3(...a), new T.Vector3(...b), r, t, c);
function fin(points: Point[], paint: string) {
  const g = new T.BufferGeometry(),
    p: number[] = [],
    c: number[] = [],
    color = new T.Color(paint);
  for (let i = 1; i < points.length - 1; i++) {
    for (const j of [0, i, i + 1]) {
      p.push(...points[j]);
      c.push(...color.toArray());
    }
  }
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

// Local forward is +Z. Cross sections go from caudal peduncle to snout.
export function swimmer(hunter: boolean) {
  const back = hunter ? "#3b5967" : "#d26527",
    side = hunter ? "#829c9a" : "#ffb34c";
  const parts: T.BufferGeometry[] = [];
  const body = new T.SphereGeometry(1, 22, 24).rotateX(Math.PI / 2);
  const p = body.attributes.position,
    tint = [];
  const dorsal = new T.Color(back),
    lateral = new T.Color(side),
    belly = new T.Color("#e9dcb8");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = 0.27 + 0.73 * T.MathUtils.smoothstep(z, -0.95, 0.31);
    const shade = belly
      .clone()
      .lerp(lateral, T.MathUtils.smoothstep(y, -0.75, -0.1))
      .lerp(dorsal, T.MathUtils.smoothstep(y, 0, 0.66));
    const stripe = Math.cos(z * 33 + 1.1 * y);
    if (hunter && stripe > 0.52 && y > 0.18) shade.multiplyScalar(0.55);
    if (!hunter && Math.abs(y - 0.11) < 0.07) shade.lerp(belly, 0.56);
    tint.push(...shade.toArray());
    p.setXYZ(i, x * k * (hunter ? 0.69 : 0.45), y * k * (hunter ? 0.7 : 0.83), z * (hunter ? 3.7 : 1.95));
  }
  body.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  body.deleteAttribute("uv");
  body.computeVertexNormals();
  parts.push(body.toNonIndexed());
  const tail = hunter ? -3.4 : -1.7;
  parts.push(
    fin(
      [
        [0, 0, tail + 0.24],
        [0, hunter ? 1.52 : 1, tail - 1.12],
        [0, 0.07, tail - 0.66],
        [0, -0.78, tail - 0.98],
      ],
      hunter ? back : "#e08a24",
    ),
  );
  parts.push(
    fin(
      [
        [0, 0.38, 0.7],
        [0, hunter ? 1.52 : 1.03, -0.38],
        [0, 0.73, -0.45],
        [0, 0.42, -1.18],
      ],
      back,
    ),
  );
  for (const sign of [-1, 1]) {
    parts.push(
      fin(
        [
          [sign * 0.25, -0.19, 0.84],
          [sign * (hunter ? 1.78 : 0.91), -0.46, -0.95],
          [sign * 0.39, -0.27, -0.27],
        ],
        back,
      ),
    );
    const z = hunter ? 2.66 : 1.34,
      x = (hunter ? 0.46 : 0.32) * sign;
    parts.push(
      oval([0.088, 0.14, 0.14], [x, 0.095, z], "#efd298"),
      oval([0.075, 0.101, 0.102], [x + sign * 0.04, 0.1, z + 0.01], "#071017"),
    );
    if (hunter)
      for (let i = 0; i < 4; i++)
        parts.push(
          segment(
            [sign * 0.605, 0.21, 1.71 + i * 0.108],
            [sign * 0.62, -0.14, 1.8 + i * 0.108],
            0.021,
            0.014,
            "#22363a",
          ),
        );
  }
  return merge(parts);
}
export function ray() {
  const parts = [
    oval([1.12, 0.33, 1.48], [0, 0, 0], "#427173", { under: "#d4cba7" }),
    segment([0, 0, -0.74], [0, 0.1, -4.1], 0.15, 0.018, "#304749"),
  ];
  for (const s of [-1, 1]) {
    const wing = new T.PlaneGeometry(1, 1, 16, 10);
    const a = wing.attributes.position,
      colors = [];
    for (let i = 0; i < a.count; i++) {
      const f = a.getX(i) + 0.5,
        t = a.getY(i) * 2;
      a.setXYZ(i, s * (0.12 + 3.3 * f), 0.16 * (1 - t * t) - 0.16 * f, t * (1.42 * (1 - f) ** 0.82 + 0.05) - f * 0.59);
      const light = 0.84 + 0.16 * Math.cos(f * 33 + t * 22);
      colors.push(0.056 * light, 0.146 * light, 0.156 * light);
    }
    wing.deleteAttribute("uv");
    wing.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    wing.computeVertexNormals();
    parts.push(wing.toNonIndexed(), oval([0.115, 0.118, 0.13], [s * 0.54, 0.25, 0.79], "#1a2829"));
  }
  return merge(parts);
}
export function crocodile() {
  const scales = "#475436";
  const parts = [
    oval([0.83, 0.55, 2.22], [0, 0, 0], scales, { under: "#ab995f" }),
    oval([0.63, 0.36, 0.94], [0, 0.1, 1.87], scales),
    oval([0.42, 0.19, 1.04], [0, 0.04, 2.87], "#657053"),
    segment([0, 0, -1.2], [0, -0.13, -5.3], 0.61, 0.045, scales),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      oval([0.19, 0.17, 0.29], [s * 0.34, 0.39, 2.21], scales),
      oval([0.07, 0.068, 0.09], [s * 0.426, 0.45, 2.38], "#eeb243"),
      oval([0.04, 0.053, 0.044], [s * 0.46, 0.46, 2.41], "#1e1209"),
    );
    for (const z of [-1.15, 1.08])
      parts.push(
        segment([s * 0.55, 0, z], [s * 1.07, -0.24, z - 0.5], 0.2, 0.11, scales),
        oval([0.155, 0.08, 0.29], [s * 1.09, -0.27, z - 0.65], scales),
      );
    for (let j = 0; j < 17; j++) {
      const z = 1.57 - j * 0.34;
      parts.push(cone(0.14, 0.27, [s * 0.24, 0.62 - Math.max(0, -z - 1) * 0.15 - 0.055 * Math.abs(z), z], "#394633"));
    }
  }
  return merge(parts);
}
export function rodent() {
  const fur = "#8a6243";
  const parts = [
    oval([0.41, 0.44, 0.74], [0, 0.36, 0], fur),
    oval([0.33, 0.33, 0.36], [0, 0.49, 0.6], fur),
    segment([0, 0.3, -0.51], [0.27, 0.09, -1.38], 0.068, 0.022, fur),
  ];
  for (const s of [-1, 1])
    parts.push(
      oval([0.13, 0.16, 0.078], [0.22 * s, 0.77, 0.51], "#b08b69"),
      oval([0.05, 0.05, 0.052], [0.25 * s, 0.56, 0.81], "#130c09"),
    );
  return merge(parts);
}
export function macaque() {
  const fur = "#75452d",
    dark = "#39251d";
  const parts = [
    oval([0.42, 0.49, 0.79], [0, 0.68, 0], fur, { under: "#c9a478" }),
    oval([0.43, 0.46, 0.46], [0, 1.1, 0.62], dark),
    oval([0.33, 0.32, 0.26], [0, 1.06, 0.91], "#d29c76"),
    oval([0.2, 0.13, 0.14], [0, 0.91, 1.11], "#915f45"),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      oval([0.07, 0.065, 0.066], [s * 0.146, 1.14, 1.12], "#190e07"),
      oval([0.13, 0.16, 0.1], [s * 0.39, 1.08, 0.73], "#b46c4c"),
    );
    for (const z of [-0.45, 0.45]) {
      const knee: Point = [s * 0.44, 0.37, z + (z < 0 ? 0.18 : -0.19)];
      parts.push(
        segment([s * 0.28, 0.76, z], knee, 0.16, 0.12, fur),
        segment(knee, [s * 0.31, 0, z + 0.12], 0.12, 0.08, dark),
        oval([0.105, 0.07, 0.22], [s * 0.31, 0.03, z + 0.17], dark),
      );
    }
  }
  let a: Point = [0, 0.71, -0.54];
  for (let j = 1; j <= 11; j++) {
    const b: Point = [0.16 * Math.sin(j * 0.31), 0.7 + 0.55 * Math.sin(j * 0.46) - 0.08 * j, -0.54 - 0.17 * j];
    parts.push(segment(a, b, 0.088 - 0.004 * j, 0.084 - 0.004 * j, fur));
    a = b;
  }
  return merge(parts);
}
export type Form = "fish" | "shark" | "croc" | "ray" | "monkey" | "mouse";
export function skin(form: Form) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: form === "fish" ? 0.31 : 0.65,
  });
  m.customProgramCacheKey = () => "animal-motion-" + form;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.motionTime = floraGlobals.uTime;
    shader.uniforms.darkness = skyUniforms.uNight;
    const swim = form === "croc" || form === "fish" || form === "shark";
    shader.vertexShader =
      "uniform float motionTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
 vec3 transformed=position;
 float phase=motionTime*${form === "fish" ? "6.7" : "3.4"}+instanceMatrix[3].x*.024+instanceMatrix[3].z*.06;
 ${
   swim
     ? `transformed.x+=sin(phase+position.z*1.25)*smoothstep(.0,3.3,-position.z)*${form === "fish" ? ".63" : ".79"};`
     : form === "ray"
       ? "transformed.y+=sin(phase*.63-abs(position.x)*.93)*.48*max(0.,abs(position.x)-.5);"
       : form === "monkey"
         ? "transformed.z+=sin(phase*2.+sign(position.x)*1.58+sign(position.z)*1.58)*(1.-smoothstep(.0,.46,position.y))*.24; transformed.x+=sin(phase+position.z)*smoothstep(.78,2.4,-position.z)*.37;"
         : "transformed.y+=abs(sin(phase*2.))*.049;"
 }
 `,
      );
    if (form === "fish" || form === "ray" || form === "shark") {
      shader.vertexShader =
        "varying vec3 shoalPos; varying vec3 bodyPos;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        bodyPos=position;
        shoalPos=(instanceMatrix * vec4(transformed,1.)).xyz;
        #include <project_vertex>`,
        );
      shader.fragmentShader =
        "varying vec3 shoalPos; varying vec3 bodyPos; uniform float motionTime; uniform float darkness;\n" +
        shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
 float glint = sin(dot(shoalPos,vec3(.73,.4,.46))+motionTime*1.3)
             + cos(dot(shoalPos,vec3(-.32,.66,.93))-motionTime);
 float lightBand=pow(max(0.,1.-abs(glint)*.86),4.)*(1.-darkness);
 diffuseColor.rgb *= 0.95+0.32*lightBand;
 ${
   form === "fish"
     ? `vec2 tile = bodyPos.zy*vec2(8.,11.);
 tile.x+=.5*mod(floor(tile.y),2.);
 float detail=1.-smoothstep(.16,.52,length(fract(tile)-vec2(.5,.36)));
 float scales=(1.-smoothstep(.35,1.4,fwidth(tile.x)+fwidth(tile.y)))*smoothstep(.14,.29,abs(bodyPos.x));
 diffuseColor.rgb+=vec3(.13,.15,.18)*detail*scales;`
     : ""
 }
 totalEmissiveRadiance += vColor.rgb * (.072+darkness*.15);`,
        );
    }
  };
  return m;
}
