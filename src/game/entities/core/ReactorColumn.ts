import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { addStaticBlocker } from '../staticBlocker';
import { reactorBaseWidth } from './config';
import { SceneGlow } from '../../shared/rendering/SceneGlow';

/** Enlarged floor-to-ceiling mounting for the ship's existing cube core. */
export function mountReactorColumn(scene: Scene, root: TransformNode, ceiling: number): void {
  const paint = (name: string, hex: string, emission = 0) => {
    const m = new StandardMaterial('core-column-' + name, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    if (emission) {
      m.disableLighting = true;
      m.emissiveColor = m.diffuseColor.scale(emission * 1.18);
    }
    m.specularColor = new Color3(0.26, 0.31, 0.35);
    return m;
  };
  const casing = paint('casing', '#324655'), edge = paint('alloy', '#8ba1a9'), dark = paint('gasket', '#172830');
  const blue = paint('plasma', '#16c5ef', 0.94), hot = paint('hot', '#83efff', 1), amber = paint('amber', '#ff7418', 1);
  const groups = new Map<StandardMaterial, Mesh[]>();
  const finish = (mesh: Mesh, m: StandardMaterial, y: number) => {
    mesh.position.y = y; mesh.material = m; mesh.isPickable = false;
    const group = groups.get(m);
    if (group) group.push(mesh); else groups.set(m, [mesh]);
    return mesh;
  };
  const ring = (y: number, height: number, bottom: number, top: number, m: StandardMaterial, sides = 16) => {
    const mesh = MeshBuilder.CreateCylinder('reactor-ring', { height, diameterBottom: bottom, diameterTop: top, tessellation: sides }, scene);
    mesh.rotation.y = Math.PI / sides; return finish(mesh, m, y);
  };
  const bar = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, m: StandardMaterial) => {
    const mesh = finish(MeshBuilder.CreateBox('reactor-bar', { width: w, height: h, depth: d }, scene), m, y);
    mesh.position.x = x; mesh.position.z = z; mesh.rotation.y = yaw; return mesh;
  };
  // Stepped base, suspended crystal and ribbed, flared ceiling connector.
  ring(-0.105, 0.23, 5.65, 5.94, dark);
  ring(0.19, 0.38, reactorBaseWidth, reactorBaseWidth, dark, 8);
  ring(0.405, 0.05, 3.54, 3.48, amber, 8);
  ring(0.68, 0.52, 3.5, 2.76, casing, 8);
  ring(1.01, 0.18, 2.84, 2.84, edge, 12);
  ring(1.18, 0.18, 2.66, 2.15, dark);
  ring(1.33, 0.12, 2.18, 2.18, blue);
  const top = ceiling * 0.61;
  ring((1.38 + top) / 2, top - 1.38, 0.19, 0.19, hot);
  const crystalPaint = paint('crystal', '#159dbb');
  crystalPaint.emissiveColor = Color3.FromHexString('#086073');
  const crystal = bar(0, (1.38 + top)/2, 0, 1.12, 1.12, 1.12, Math.PI/4, crystalPaint);
  crystal.rotation.z = 0.24;
  // A bevel-like luminous frame outlines the cube through the containment glass.
  crystal.computeWorldMatrix(true);
  for (const axis of ['x', 'y', 'z'] as const) for (const a of [-0.55, 0.55]) for (const b of [-0.55, 0.55]) {
    const p = axis === 'x' ? new Vector3(0,a,b) : axis === 'y' ? new Vector3(a,0,b) : new Vector3(a,b,0);
    const edgeBar = bar(0,0,0,axis === 'x' ? 1.14 : 0.045,axis === 'y' ? 1.14 : 0.045,axis === 'z' ? 1.14 : 0.045,0,hot);
    edgeBar.position.copyFrom(Vector3.TransformCoordinates(p, crystal.getWorldMatrix()));
    edgeBar.rotation.copyFrom(crystal.rotation);
  }
  for (let i = 0; i < 6; ++i) {
    const angle = i * Math.PI / 3, dx = Math.sin(angle), dz = Math.cos(angle);
    bar(dx * 0.99, (1.38 + top)/2, dz * 0.99, 0.14, top - 1.38, 0.14, angle, casing);
    bar(dx * 1.08, (1.38 + top)/2, dz * 1.08, 0.047, top - 1.54, 0.045, angle, blue);
  }
  ring(top, 0.18, 2.18, 2.26, blue);
  ring(top + 0.23, 0.31, 2.27, 2.7, casing);
  ring(top + 0.46, 0.15, 2.75, 2.75, edge);
  const neck = top + 0.53, collar = ceiling - 0.58;
  ring((neck + collar)/2, collar - neck, 2.5, 4.65, casing, 24);
  ring(neck + 0.22, 0.13, 2.83, 2.98, amber);
  ring(collar - 0.28, 0.13, 4.47, 4.51, blue);
  ring(ceiling - 0.32, 0.64, 4.85, 5.3, dark);
  // The vault's octagonal socket rises above the tops of the wall modules.
  ring(ceiling + 0.32, 0.66, 5.28, 6.38, edge);
  for (let i = 0; i < 8; ++i) {
    const yaw = i * Math.PI/4, dx = Math.sin(yaw), dz = Math.cos(yaw);
    bar(dx*1.56, 0.68, dz*1.56, 0.77, 0.43, 0.22, yaw, edge);
    bar(dx*1.68, 0.68, dz*1.68, 0.43, 0.18, 0.06, yaw, amber);
    bar(dx*1.25, top+0.25, dz*1.25, 0.46, 0.38, 0.22, yaw, dark);
    const shield = bar(dx*1.72, (neck+collar)/2, dz*1.72, 0.62, collar-neck-0.26, 0.16, yaw, edge);
    shield.rotation.x = 0.42;
    bar(dx*2.48, ceiling-0.38, dz*2.48, 0.76, 0.31, 0.12, yaw, casing);
  }
  for (const meshes of groups.values()) {
    const batch = Mesh.MergeMeshes(meshes, true, true)!;
    batch.name = 'reactor-column-' + batch.material!.name;
    batch.parent = root; batch.isPickable = false;
    if (batch.material === amber) SceneGlow.forScene(scene).addFixture(batch);
  }
  const glass = paint('containment-glass', '#63dbef');
  glass.alpha = 0.16;
  const chamber = MeshBuilder.CreateCylinder('reactor-glass', {height: top - 1.38, diameter: 1.94, tessellation: 24}, scene);
  chamber.parent = root; chamber.position.y = (1.38 + top)/2; chamber.material = glass; chamber.isPickable = false;
  addStaticBlocker(scene, root, 'core-blocker', new Vector3(reactorBaseWidth, 2.5, reactorBaseWidth), 1.25);
}
