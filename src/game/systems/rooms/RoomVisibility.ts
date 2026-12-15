import { Frustum, Matrix, type AbstractMesh, type Scene, type Vector3 } from '@babylonjs/core';
import type { SlidingDoor } from '../../entities/doors/SlidingDoor';
import { roomVisibilityConfig as cfg } from './config';

type Span = { center: Pick<Vector3,'z'>; radius: number };

/** The modules built by connectRooms form a straight chain along +Z.
 * Only filter Babylon's render list. Picking, collisions and simulation still see every mesh.
 */
export class RoomVisibility {
  private readonly spans = new WeakMap<AbstractMesh,Span>();
  private readonly registeredDoors = new WeakSet<SlidingDoor>();
  private readonly planes = Frustum.GetPlanes(Matrix.Identity());
  private readonly candidates = { data: [] as AbstractMesh[], length: 0 };
  private readonly original;
  private near = -Infinity;
  private far = Infinity;
  private hasCamera = false;

  constructor(private readonly scene:Scene, private readonly doors:readonly SlidingDoor[]) {
    this.original=scene.getActiveMeshCandidates;
    scene.getActiveMeshCandidates=this.filter;
  }

  track(meshes:readonly AbstractMesh[],center:Pick<Vector3,'z'>,radius:number) {
    const span={center,radius};
    for (const mesh of meshes) if (mesh.renderingGroupId===0) this.spans.set(mesh,span);
  }

  /** Fixed scenery, including corridor sections. Sliding leaves travel along X only. */
  trackScenery(first:number) {
    for (let i=first;i<this.scene.meshes.length;i++) {
      const mesh=this.scene.meshes[i];
      mesh.computeWorldMatrix(true);
      const box=mesh.getBoundingInfo().boundingBox;
      this.spans.set(mesh,{center:{z:box.centerWorld.z},radius:box.extendSizeWorld.z});
    }
  }

  update() {
    const camera=this.scene.activeCamera;
    this.near=-Infinity;
    this.far=Infinity;
    this.hasCamera=!!camera;
    if (!camera) return;
    camera.getViewMatrix();
    camera.getProjectionMatrix();
    Frustum.GetPlanesToRef(camera.getTransformationMatrix(),this.planes);
    const eye=camera.globalPosition.z;
    for (const door of this.doors) {
      // Repairs replace the instance and its voxel chunks in the same slot.
      if (!this.registeredDoors.has(door)) {
        this.registeredDoors.add(door);
        const depth=door.config.voxelSize*door.config.voxelLayers;
        for (const target of door.targets) this.track(target.model.getIntactMeshes(),door.position,depth);
      }
      const {x,y,z}=door.position;
      // Allow the camera to cross the reveal without clipping the adjoining shell.
      if (Math.abs(z-eye)<cfg.cameraClearance || z<this.near || z>this.far) continue;
      const sealed=door.state==='closed' && !door.skin?.inspectionWindow && !door.isDamaged;
      if (!sealed) {
        const h=door.config.panelHeight/2;
        if (this.inView(x,y+h,z,door.width/2,h,cfg.doorwayDepth)) continue;
      }
      if (z>eye) this.far=z;
      else this.near=z;
    }
  }

  private inView(x:number,y:number,z:number,rx:number,ry:number,rz:number) {
    for (const plane of this.planes) {
      const n=plane.normal;
      const extent=Math.abs(n.x)*rx+Math.abs(n.y)*ry+Math.abs(n.z)*rz;
      if (n.x*x+n.y*y+n.z*z+plane.d < -extent-cfg.frustumPadding) return false;
    }
    return true;
  }

  intersects(z:number,radius:number) {
    return z+radius>=this.near-cfg.doorwayDepth && z-radius<=this.far+cfg.doorwayDepth;
  }

  visible(p:Readonly<Vector3>,radius:number) {
    return !this.hasCamera || (this.intersects(p.z,radius) && this.inView(p.x,p.y,p.z,radius,radius,radius));
  }

  private readonly filter=()=>{
    // Doors may have opened or broken since simulation. Also cover paused frames and camera changes.
    this.update();
    const source=this.original.call(this.scene);
    const out=this.candidates;
    let count=0;
    for (let i=0;i<source.length;i++) {
      const mesh=source.data[i], span=this.spans.get(mesh);
      if (!span || this.intersects(span.center.z,span.radius)) out.data[count++]=mesh;
    }
    out.data.length=out.length=count;
    return out;
  };

  dispose() {
    if (this.scene.getActiveMeshCandidates===this.filter) this.scene.getActiveMeshCandidates=this.original;
    this.candidates.data.length=this.candidates.length=0;
  }
}
