import { Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';

const textureSize = 128;

// One translucent soap film texture shared by the shot and the short-lived foam.
function soapFilm(scene: Scene) {
  const texture = new DynamicTexture('soap-film', textureSize, scene, true);
  texture.hasAlpha = true;
  const ctx = texture.getContext();
  const fill = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);
  for (const [stop, color] of [
    [0, '#32dfff36'], [.65, '#55dfff5c'], [.88, '#91ffffa8'],
    [.96, '#c7fffff2'], [1, '#50adff00']
  ] as const) fill.addColorStop(stop, color);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, textureSize, textureSize);
  if ('lineCap' in ctx) ctx.lineCap = 'round';
  function arc(radius: number, start: number, end: number, width: number, color: string) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(64, 64, radius, start, end);
    ctx.stroke();
  }
  arc(56, -.8, .45, 6, '#96ffea');
  arc(55, .45, 1.6, 8, '#ffb9f4');
  arc(53, 1.75, 2.85, 6, '#7ebeff');
  arc(54, 3.2, 4.65, 7, '#c2faff');
  arc(43, 3.75, 4.25, 11, '#ffffff');
  arc(44, 4.54, 4.56, 7, '#ffffff');
  arc(46, .42, .94, 4, '#fffbe6');
  texture.update();
  return texture;
}

type Foam = { mesh: Mesh; velocity: Vector3; life: number; duration: number; diameter: number };

export class BubbleVisual {
  private readonly material: StandardMaterial;
  private readonly orientation = new Quaternion();
  private readonly foam: Foam[] = [];

  constructor(private readonly scene: Scene) {
    const material = this.material = new StandardMaterial('soap', scene);
    material.disableLighting = true;
    material.emissiveColor = Color3.White();
    material.diffuseTexture = soapFilm(scene);
    material.useAlphaFromDiffuseTexture = true;
  }

  private bubble(name: string) {
    const mesh = MeshBuilder.CreatePlane(name, { size: 1 }, this.scene);
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    mesh.material = this.material;
    mesh.isPickable = false;
    return mesh;
  }

  launch(origin: Vector3, direction: Vector3, cubeSize: number) {
    const mesh = this.bubble('soap-shot');
    // Fit the film around the diagonal of the original projectile face.
    mesh.scaling.setAll(cubeSize * Math.SQRT2);
    this.scatter(origin, direction, false);
    return mesh;
  }

  pop(point: Vector3, normal: Vector3) {
    this.scatter(point, normal, true);
  }

  private scatter(point: Vector3, axis: Vector3, burst: boolean) {
    // Foam is visual only. It never enters the projectile or damage queues.
    Quaternion.FromUnitVectorsToRef(Vector3.LeftHandedForwardReadOnly, axis, this.orientation);
    const count = burst ? 9 : 8;
    for (let i = 0; i < count; i++) {
      let f = this.foam.find(p => p.life <= 0);
      if (!f) {
        f = {mesh: this.bubble('soap-foam'), velocity: new Vector3(), life: 0, duration: 0, diameter: 0};
        this.foam.push(f);
      }
      f.mesh.setEnabled(true);
      const angle = 2 * Math.PI * (i + Math.random() * .5) / count;
      const speed = (.65 + Math.random() * .7) * (burst ? 2 : 1.2);
      f.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed + .28, 0);
      f.velocity.rotateByQuaternionToRef(this.orientation, f.velocity);
      axis.scaleAndAddToRef(burst ? 1.8 : 2 + Math.random() * 2, f.velocity);
      f.mesh.position.copyFrom(point);
      f.velocity.scaleAndAddToRef(.018, f.mesh.position);
      f.life = f.duration = .16 + Math.random() * .14;
      f.diameter = (.025 + Math.random() * .045) * (burst ? 1.7 : 1);
      f.mesh.scaling.setAll(f.diameter);
    }
  }

  update(dt: number) {
    for (const f of this.foam) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.setEnabled(false);
        continue;
      }
      f.velocity.y += dt * 1.8;
      f.velocity.scaleAndAddToRef(dt, f.mesh.position);
      f.mesh.scaling.setAll(f.diameter * Math.sqrt(f.life / f.duration));
    }
  }

  dispose() {
    for (const f of this.foam) f.mesh.dispose();
    this.material.dispose(false, true);
  }
}
