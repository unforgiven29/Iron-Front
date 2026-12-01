/**
 * Simple procedural cockpit shell: tub, side walls, nose deck, bulkhead, seat and canopy frame.
 *
 * Visual blockout only (no measured geometry, never used for reach or vision analysis). The
 * shell is described in body FRD metres from the design eye point and returned in the cockpit
 * camera frame (x right, y up, z aft), the same frame the Three.js view places its parts in.
 * All boxes sharing a material are merged into one mesh, so the shell costs two draw calls
 * (plus one for the transparent glazing) regardless of how many pieces it has.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface SimpleCockpitShellSpec {
  readonly name: string;
  /** Half-width of the tub between the side walls, metres. */
  readonly halfWidthM: number;
  /** Canopy sill height below the eye, metres. */
  readonly sillDownM: number;
  /** Cockpit floor below the eye, metres. */
  readonly floorDownM: number;
  /** Forward face of the instrument bulkhead ahead of the eye, metres. */
  readonly bulkheadXM: number;
  /** Top of the glareshield below the eye, metres. */
  readonly glareDownM: number;
  /** Rear face of the cockpit (seat back / aft bulkhead) behind the eye, metres. */
  readonly aftXM: number;
  /** Windscreen/canopy arch: forward post and aft bow positions ahead of the eye, metres. */
  readonly archFrontXM: number;
  readonly archAftXM: number;
  /** Canopy arch crown height above the eye, metres. */
  readonly archCrownUpM: number;
  /** Add a blank, tilted instrument panel slab on the bulkhead (for cockpits with no panel parts of their own). */
  readonly blankPanel?: boolean;
  /** Structure and trim colours. */
  readonly structureColor: string;
  readonly trimColor: string;
}

type Piece = { readonly kind: "structure" | "trim"; readonly geometry: THREE.BufferGeometry };

/** Box centred at body FRD `c` with body-axis size `s` (length x, width y, height z). */
function boxPiece(kind: Piece["kind"], c: readonly [number, number, number], s: readonly [number, number, number], pitchRad = 0, rollRad = 0): Piece {
  const geometry = new THREE.BoxGeometry(s[1], s[2], s[0]).toNonIndexed();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(c[1], -c[2], -c[0]),
    // Body pitch-up (+) is a rotation about camera x; body roll right (+) is about camera -z.
    new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchRad, 0, -rollRad, "XYZ")),
    new THREE.Vector3(1, 1, 1)
  );
  geometry.applyMatrix4(m);
  geometry.deleteAttribute("uv");
  return { kind, geometry };
}

/** A beam between two body-frame points. */
function beam(kind: Piece["kind"], a: readonly [number, number, number], b: readonly [number, number, number], thickM: number): Piece {
  const pa = new THREE.Vector3(a[1], -a[2], -a[0]);
  const pb = new THREE.Vector3(b[1], -b[2], -b[0]);
  const length = pa.distanceTo(pb);
  const geometry = new THREE.BoxGeometry(thickM, thickM, length).toNonIndexed();
  const m = new THREE.Matrix4().lookAt(pa, pb, new THREE.Vector3(0, 1, 0));
  m.setPosition(pa.clone().add(pb).multiplyScalar(0.5));
  // lookAt aims -z at the target; the box's long axis is z, which is symmetric, so no flip is needed.
  geometry.applyMatrix4(m);
  geometry.deleteAttribute("uv");
  return { kind, geometry };
}

export function createSimpleCockpitShell(spec: SimpleCockpitShellSpec): THREE.Group {
  const w = spec.halfWidthM, sill = spec.sillDownM, floor = spec.floorDownM;
  const front = spec.bulkheadXM, aft = spec.aftXM;
  const pieces: Piece[] = [];

  // Tub: floor and side walls from floor up to the canopy sill.
  const tubLength = front - aft;
  const tubX = (front + aft) / 2;
  pieces.push(boxPiece("structure", [tubX, 0, floor + 0.02], [tubLength, 2 * w + 0.12, 0.04]));
  for (const side of [-1, 1] as const) {
    pieces.push(boxPiece("structure", [tubX, side * (w + 0.03), (sill + floor) / 2], [tubLength, 0.06, floor - sill]));
    // Console decks: inboard shelves just below the sill, where the stick and throttle sit.
    pieces.push(boxPiece("trim", [tubX + 0.15, side * (w - 0.1), sill + 0.18], [tubLength - 0.3, 0.2, 0.05]));
    // Canopy sill rail.
    pieces.push(boxPiece("trim", [tubX, side * (w + 0.03), sill - 0.01], [tubLength, 0.08, 0.04]));
  }

  // Forward bulkhead behind the instrument panel, and the glareshield / nose deck sloping forward
  // from it so the pilot sees a solid cowl rather than the ground through the dash.
  pieces.push(boxPiece("structure", [front + 0.04, 0, (spec.glareDownM + floor) / 2], [0.08, 2 * w + 0.12, floor - spec.glareDownM]));
  pieces.push(boxPiece("trim", [front + 0.35, 0, spec.glareDownM + 0.02], [0.9, 2 * w + 0.12, 0.04], -0.1));
  pieces.push(boxPiece("trim", [front - 0.05, 0, spec.glareDownM - 0.01], [0.18, 2 * w + 0.12, 0.05]));

  if (spec.blankPanel) {
    const panelH = Math.min(0.6, floor - spec.glareDownM - 0.1);
    pieces.push(boxPiece("trim", [front - 0.06, 0, spec.glareDownM + 0.02 + panelH / 2], [0.05, 2 * w * 0.9, panelH], 0.3));
    pieces.push(boxPiece("structure", [front - 0.02, 0, spec.glareDownM + 0.02 + panelH / 2], [0.06, 2 * w * 0.9 + 0.06, panelH + 0.04], 0.3));
  }

  // Aft bulkhead and seat back with headrest.
  pieces.push(boxPiece("structure", [aft - 0.04, 0, (sill + floor) / 2 - 0.3], [0.08, 2 * w + 0.12, floor - sill + 0.6]));
  pieces.push(boxPiece("trim", [aft + 0.1, 0, 0.45], [0.1, 0.4, 0.7], 0.2));
  pieces.push(boxPiece("trim", [aft + 0.08, 0, -0.08], [0.1, 0.24, 0.16]));
  pieces.push(boxPiece("trim", [aft + 0.3, 0, 0.78], [0.5, 0.42, 0.1]));

  // Canopy frame: forward windscreen arch (two posts and a crown bow) and an aft bow.
  const crown = -spec.archCrownUpM;
  const shoulderY = w * 0.55;
  for (const side of [-1, 1] as const) {
    pieces.push(beam("trim", [spec.archFrontXM, side * (w + 0.03), sill], [spec.archFrontXM - 0.18, side * shoulderY, crown * 0.8], 0.03));
    pieces.push(beam("trim", [spec.archAftXM, side * (w + 0.03), sill], [spec.archAftXM, side * shoulderY, crown * 0.85], 0.035));
    // Long rail from windscreen post to aft bow, following the canopy shoulder.
    pieces.push(beam("trim", [spec.archFrontXM - 0.18, side * shoulderY, crown * 0.8], [spec.archAftXM, side * shoulderY, crown * 0.85], 0.025));
  }
  pieces.push(beam("trim", [spec.archFrontXM - 0.18, -shoulderY, crown * 0.8], [spec.archFrontXM - 0.18, shoulderY, crown * 0.8], 0.03));
  pieces.push(beam("trim", [spec.archAftXM, -shoulderY, crown * 0.85], [spec.archAftXM, shoulderY, crown * 0.85], 0.035));

  const group = new THREE.Group();
  group.name = spec.name;
  for (const kind of ["structure", "trim"] as const) {
    const geometries = pieces.filter((p) => p.kind === kind).map((p) => p.geometry);
    const merged = mergeGeometries(geometries, false);
    for (const g of geometries) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({
      color: kind === "structure" ? spec.structureColor : spec.trimColor,
      roughness: 0.9,
      metalness: 0.05
    }));
    mesh.name = `${spec.name}-${kind}`;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  group.userData["shell"] = true;
  group.userData["visualMode"] = "simple-blockout";
  return group;
}
