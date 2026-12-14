import { Ray, Vector3, type AbstractMesh, type Scene } from '@babylonjs/core';

export interface ThrowProfile {
  speed: number; lift: number; gravity: number; // m/s, m/s, m/s²
  radius: number; bounce: number; maxBounces: number;
  delayAfterLanding: number; // seconds from first floor contact
}

export interface ThrownObject {
  readonly position: Vector3;
  move(dt: number, airborne: boolean): void;
  finish(): void;
  dispose(): void;
}

interface Flight {
  object: ThrownObject;
  profile: ThrowProfile;
  velocity: Vector3;
  elapsed: number;
  landed?: number;
  bounces: number;
  resting: boolean;
}

// Kinematic sweeps against the level only. No rigid body or impulses on actors.
export class ThrowSystem {
  private readonly flights: Flight[] = [];
  constructor(private readonly scene: Scene, private readonly ignore: (mesh:AbstractMesh)=>boolean) {}

  launch(aim: Ray, object: ThrownObject, profile: ThrowProfile) {
    object.position.copyFrom(aim.origin);
    const velocity=aim.direction.normalizeToNew().scaleInPlace(profile.speed);
    velocity.y+=profile.lift;
    this.flights.push({object,profile,velocity,elapsed:0,bounces:0,resting:false});
  }

  update(dt: number) {
    for (let i=this.flights.length-1;i>=0;i--) {
      const flight=this.flights[i];
      for (let left=dt;left>0;left-=1/60) {
        const step=Math.min(left,1/60);
        flight.elapsed+=step;
        if (!flight.resting) this.advance(flight,step);
        if (flight.landed!==undefined && flight.elapsed-flight.landed>=flight.profile.delayAfterLanding) {
          this.flights.splice(i,1);
          flight.object.finish();
          flight.object.dispose();
          break;
        }
        // Lost over the edge of a map.
        if (flight.landed===undefined && flight.elapsed>15) {
          this.flights.splice(i,1);
          flight.object.dispose();
          break;
        }
        flight.object.move(step,!flight.resting);
      }
    }
  }

  private advance(f: Flight, dt: number) {
    const {profile,velocity,object:{position}}=f;
    velocity.y-=profile.gravity*dt;
    const distance=velocity.length()*dt;
    if (distance<1e-8) return;
    const direction=velocity.normalizeToNew();
    const ray=new Ray(position,direction,distance+profile.radius);
    const hit=this.scene.pickWithRay(ray,m=>m.checkCollisions && m.isPickable &&
      m.isEnabled() && !m.metadata?.voxelDebris && !this.ignore(m));
    const n=hit?.hit && hit.getNormal(true,false);
    if (!n || !hit?.pickedPoint) {
      position.addInPlace(velocity.scale(dt));
      return;
    }
    if (Vector3.Dot(n,velocity)>0) n.negateInPlace();
    // Resolve only the normal component, preserving travel along sloped decks.
    position.addInPlace(velocity.scale(dt));
    const gap=Vector3.Dot(position.subtract(hit.pickedPoint),n);
    position.addInPlace(n.scale(profile.radius+.001-gap));
    const vn=Vector3.Dot(velocity,n);
    velocity.subtractInPlace(n.scale(vn));
    if (n.y>.65) {
      f.landed ??= f.elapsed;
      if (f.bounces>=profile.maxBounces || -vn<.55) {
        f.resting=true;
        velocity.setAll(0);
        return;
      }
      f.bounces++;
      velocity.scaleInPlace(.44);
    }
    velocity.subtractInPlace(n.scale(vn*profile.bounce));
  }

  dispose() {
    for (const f of this.flights) f.object.dispose();
    this.flights.length=0;
  }
}
