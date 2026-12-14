import { useMemo } from "react";
import * as T from "three";
import { shoreSeat } from "./lair";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// One piece of driftwood above the tide. Its tip meets the guide's feet.
export function CoastalPerch() {
  const g = useMemo(() => {
    const bends = [
      [
        [-7, -16, 0.5],
        [-5, -8, 1],
        [-3, -2.3, 0.3],
        [0, -0.24, 0],
        [1.4, -0.56, 0.3],
      ],
      [
        [-4, -5, 1],
        [-6, -3, -0.4],
        [-6.6, 0.3, -2.2],
        [-6, 1.7, -3],
      ],
      [
        [-4, -6, 0.9],
        [-2, -9, -1],
        [0.5, -13, -1],
        [0.4, -16, -4],
      ],
      [
        [-3, -2.4, 0.4],
        [-2, -1, -1],
        [-0.5, -0.3, -1.7],
      ],
    ];
    const parts = bends.map((points, i) => {
      const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
      const tube = new T.TubeGeometry(path, 28, 1, 12, false);
      const p = tube.attributes.position,
        v = new T.Vector3();
      for (let j = 0; j < p.count; j++) {
        const t = Math.floor(j / 13) / 28,
          c = path.getPointAt(t);
        v.fromBufferAttribute(p, j)
          .sub(c)
          .multiplyScalar((1 - t * 0.92) * (i ? 0.55 : 1.07) * (0.96 + 0.06 * Math.sin(((j % 13) * 3.14) / 3)))
          .add(c);
        p.setXYZ(j, v.x, v.y, v.z);
      }
      tube.computeVertexNormals();
      return tube;
    });
    const out = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return out;
  }, []);
  return (
    <mesh geometry={g} position={shoreSeat("mangrove")} castShadow receiveShadow raycast={() => undefined}>
      <meshStandardMaterial color="#79573b" roughness={0.84} />
    </mesh>
  );
}
