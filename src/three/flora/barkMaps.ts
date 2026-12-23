import * as THREE from "three";
import { PACKED_NORMAL, barkScan, type BarkKind } from "../scans";

/**
 * The scanned bark a material needs, as MeshStandardMaterial parameters. With
 * no scans to hand it is plain wood in the asked-for colour.
 */
export function barkParameters(kind: BarkKind): THREE.MeshStandardMaterialParameters {
  const scan = barkScan(kind);
  // `defines` is a real material property, only missing from the parameter types.
  const defines = { STANDARD: "", ...(scan ? PACKED_NORMAL : {}) };
  return { map: scan?.map ?? null, normalMap: scan?.normalMap ?? null, ...({ defines } as object) };
}
