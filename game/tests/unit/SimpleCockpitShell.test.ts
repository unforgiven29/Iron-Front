import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { F16_COCKPIT_LAYOUT } from "../../src/platforms/aircraft/f16c-block50/F16CockpitLayout.js";

describe("simple cockpit shell (F-16 layout)", () => {
  const shell = F16_COCKPIT_LAYOUT.buildShell?.();

  it("is provided by the layout and merged into few finite meshes", () => {
    expect(shell).toBeDefined();
    const meshes: THREE.Mesh[] = [];
    shell?.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
    expect(meshes.length).toBe(2);
    for (const m of meshes) {
      const p = m.geometry.getAttribute("position");
      expect(p.count).toBeGreaterThan(0);
      for (let i = 0; i < p.count * 3; i++) expect(Number.isFinite(p.array[i])).toBe(true);
    }
  });

  it("encloses the pilot: floor below, windscreen crown above, instrument bulkhead ahead", () => {
    const box = new THREE.Box3().setFromObject(shell!);
    // Camera frame: x right, y up, z aft; the eye is the origin.
    expect(box.min.y).toBeLessThan(-0.9);
    expect(box.max.y).toBeGreaterThan(0.4);
    expect(box.min.z).toBeLessThan(-0.9);
    expect(box.max.z).toBeGreaterThan(0.3);
    expect(box.max.x - box.min.x).toBeLessThan(1.2);
  });

  it("keeps the simple parts that carry behaviour (screens, stick, throttle, switches)", () => {
    const ids = F16_COCKPIT_LAYOUT.parts.map((p) => p.id);
    for (const id of ["mfd-left", "mfd-right", "side-stick", "throttle", "sw-flcs", "sw-cg"]) expect(ids).toContain(id);
  });
});
