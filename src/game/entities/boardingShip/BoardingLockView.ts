import { Color3, Mesh, MeshBuilder, type PhysicsAggregate, Scene, StandardMaterial,
  TransformNode, VertexBuffer } from '@babylonjs/core';
import type { BoardingPort } from '../../levels/layout/BoardingPort';
import { attachPhysicalBlocker } from '../../systems/movement/physicalBlocker';
import { doorHeight as height, doorWidth as width } from '../../levels/layout/workshopLayout';

/** Permanent outer ship hatch. Only the wave transport drives its two shutters. */
export class BoardingLockView {
  private readonly root: TransformNode;
  private readonly shutters: Mesh[] = [];
  private readonly barrier: PhysicsAggregate;
  private readonly paint: StandardMaterial;

  constructor(scene: Scene, port: BoardingPort) {
    this.root = new TransformNode('boarding-collar', scene);
    this.root.position.copyFrom(port.point(0,port.length));
    this.root.rotation.y = port.yaw;
    this.paint = new StandardMaterial('boarding-collar-paint',scene);
    this.paint.specularColor = Color3.Black();
    const panel = (x: number,y: number,z: number,w: number,h: number,d: number,color: string) => {
      const part = MeshBuilder.CreateBox('dock-panel',{width:w,height:h,depth:d},scene);
      part.position.set(x,y,z);
      const rgb = Color3.FromHexString(color);
      part.setVerticesData(VertexBuffer.ColorKind, Array.from({length:part.getTotalVertices()},() => [rgb.r,rgb.g,rgb.b,1]).flat());
      return part;
    };
    const batch = (name: string,parts: Mesh[]) => {
      const mesh = Mesh.MergeMeshes(parts,true,true)!;
      mesh.name = name;
      mesh.material = this.paint;
      mesh.parent = this.root;
      mesh.isPickable = mesh.checkCollisions = true;
      return mesh;
    };
    const frame = [panel(0,height+.19,0,width+.86,.38,.54,'#587487'),
      panel(0,height+.11,-.29,1.35,.13,.08,'#FFB342')];
    for (const s of [-1,1]) {
      frame.push(panel(s*(width/2+.17),height/2,0,.34,height,.54,'#344955'),
        panel(s*(width/2+.12),height*.55,-.29,.09,1.20,.07,'#FFC054'));
      const x = s*width/4;
      const parts = [panel(x,height/2,-.12,width/2,height,.17,'#334958'),
        panel(x,height*.54,-.22,width/2-.12,height*.73,.07,'#577887'),
        panel(x,height*.55,-.28,width/2-.38,.12,.06,'#89DCD7'),
        panel(x,.25,-.24,width/2-.16,.22,.07,'#203944')];
      for (let i=0;i<3;i++) parts.push(panel(x+(i-1)*.50,.25,-.29,.23,.19,.045,'#F9A738'));
      this.shutters.push(batch('boarding-shutter-'+s,parts));
    }
    batch('boarding-lock-frame',frame);
    // Havok stops the player. Zombies use the navigation grid, shots use mesh picking.
    const limit = MeshBuilder.CreateBox('boarding-player-limit',{width:width+.18,height:height+.3,depth:.15},scene);
    limit.position.copyFrom(port.point(0,port.length-.32,height/2));
    limit.rotation.y = port.yaw;
    limit.isVisible = limit.isPickable = false;
    this.barrier = attachPhysicalBlocker(limit);
  }

  setOpen(fraction: number): void {
    this.shutters.forEach((mesh,i) => {
      mesh.position.x = (i*2-1)*(width/2+.05)*fraction;
      mesh.setEnabled(fraction<1);
    });
  }
  dispose(): void {
    const limit = this.barrier.transformNode;
    this.barrier.dispose();
    limit.dispose();
    this.root.dispose();
    this.paint.dispose();
  }
}
