import { type AssetContainer, MeshBuilder, type PhysicsAggregate, type Scene, Vector3 } from '@babylonjs/core';
import { attachPhysicalBlocker } from '../../systems/movement/physicalBlocker';
import type { ReactorRoomLayout } from '../../levels/layout/ReactorRoomLayout';
import type { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import { DeliveryDockVisual } from './DeliveryDockVisual';
import { dockConfig as cfg } from './config';

export class DeliveryDock {
  private readonly visual: DeliveryDockVisual;
  private flight = 0;
  private approaching = false;
  dockingProgress = 0;
  secondsToDock?: number;
  get shuttlePosition() { return this.visual.shuttlePosition; }
  private outer = 0;
  private inner = 0;
  private readonly gate;
  private barrier?: PhysicsAggregate;
  private readonly origin;
  private readonly forward;
  readonly yaw = cfg.sector*Math.PI/4;
  readonly target;
  get ready() { return this.flight === 1; }
  get open() { return this.outer === 1 && this.inner === 1; }
  get away() { return this.flight === 0; }

  constructor(scene:Scene, private readonly room:ReactorRoomLayout, model:AssetContainer,
    private readonly grid:NavigationGrid) {
    this.origin = this.point(0);
    this.forward = this.point(1).subtract(this.origin);
    this.target = this.point(.16,0,1.48);
    this.visual = new DeliveryDockVisual(scene,model,this.origin,this.yaw,room.radius);
    this.gate = MeshBuilder.CreateBox('courier-gate',{width:cfg.width,height:cfg.height,depth:.48},scene);
    this.gate.position.copyFrom(this.point(.31,0,cfg.height/2));
    this.gate.rotation.y = this.yaw;
    this.gate.isVisible = false;
    this.block(true);
  }

  point(depth:number, across=0, height=0) { return this.room.at(cfg.sector,-depth,height,across); }
  depth(p:Vector3) { return Vector3.Dot(p.subtract(this.origin),this.forward); }

  private block(closed:boolean) {
    if (closed === !!this.barrier) return;
    this.gate.isPickable = this.gate.checkCollisions = closed;
    this.barrier?.dispose();
    this.barrier = closed ? attachPhysicalBlocker(this.gate) : undefined;
    if (closed) this.grid.add(this.bounds);
    else this.grid.remove(this.bounds);
  }

  private gateBounds?: Parameters<NavigationGrid['add']>[0];
  private get bounds() {
    const {x,z} = this.gate.position;
    return this.gateBounds ??= {
      min:new Vector3(x-2,0,z-2), max:new Vector3(x+2,cfg.height,z+2),
      footprint:{x,z,sin:Math.sin(this.yaw),cos:Math.cos(this.yaw),halfWidth:cfg.width/2,halfDepth:.24}
    };
  }

  restoreDocked() {
    this.secondsToDock = undefined;
    this.dockingProgress = 0;
    this.flight = 1;
    this.visual.pose(this.flight,this.outer,this.inner);
  }

  update(dt:number, visit:boolean, access:boolean, player:Vector3) {
    const {flight,outer,inner} = this;
    const door = dt/cfg.doorSeconds;
    // A recall during undocking retraces the short departure instead of jumping to the window.
    if (visit && this.away) this.approaching = true;
    if (!visit && flight === 1) this.approaching = false;
    const {seconds, dockingSeconds} = cfg.windowPass;
    const duration = this.approaching ? seconds + dockingSeconds : cfg.departureSeconds;
    const step = dt/duration;
    this.dockingProgress = 0;
    this.secondsToDock = undefined;
    if (visit && !this.ready) {
      this.flight = Math.min(1,this.flight+step);
      this.secondsToDock = (1 - this.flight) * duration;
      this.dockingProgress = Math.max(0, 1 - this.secondsToDock / dockingSeconds);
    } else if (visit && access) {
      // Docking enables the offer. Only an accepted delivery opens both hatches.
      this.outer = Math.min(1,this.outer+door);
      this.inner = Math.min(1,this.inner+door);
    } else if (this.inner > 0) {
      if (this.depth(player) < -cfg.playerClearance) this.inner = Math.max(0,this.inner-door);
    } else if (this.outer > 0) this.outer = Math.max(0,this.outer-door);
    else if (!visit) this.flight = Math.max(0,this.flight-step);
    if (flight === this.flight && outer === this.outer && inner === this.inner) return;
    this.block(!this.open);
    this.visual.pose(this.flight,this.outer,this.inner,this.approaching);
  }

  dispose() {
    this.barrier?.dispose();
    this.gate.dispose();
    this.visual.dispose();
  }
}
