import type { PlayerBlocker } from '../../systems/movement/PlayerBlockers';
import { limitPlayerVelocity, resolvePlayerContacts } from '../../systems/movement/playerMotion';
import { observe } from '../../shared/combatProbe';
import { FreeCamera, TransformNode, Scene, Vector3 } from '@babylonjs/core';
import { CharacterSupportedState, PhysicsCharacterController } from '@babylonjs/core/Physics/v2/characterController';
import type { PlayerEquipment } from '../weapons/PlayerEquipment';
import type { EquipmentSlotId } from '../weapons/WeaponSlot';
import { playerConfig as config } from './config';
import { PlayerBodyView } from './view/PlayerBodyView';

export class PlayerCharacter {
  readonly camera: FreeCamera;
  readonly bodyView:PlayerBodyView;
  readonly visibilityHeight = config.bodyHeight;
  readonly visibilityRadius = config.bodyRadius;
  health: number = config.maxHealth;
  private readonly body: TransformNode;
  private readonly controller: PhysicsCharacterController;
  private readonly gravity = new Vector3(0, -config.gravity, 0);
  private readonly horizontalVelocity = new Vector3();
  private movementSpeed = 0;
  private movementSpeedRatioValue = 0;
  private equipmentValue?: PlayerEquipment;

  constructor(scene: Scene, feetPosition: Vector3) {
    this.body = new TransformNode('player', scene);
    this.body.position.copyFrom(feetPosition);
    this.body.position.y += config.bodyHeight / 2;
    this.controller = new PhysicsCharacterController(this.body.position, {
      capsuleHeight: config.bodyHeight, capsuleRadius: config.bodyRadius
    }, scene);
    this.controller.characterStrength = config.pushStrength;
    scene.onDisposeObservable.addOnce(() => this.controller.dispose());
    this.camera = new FreeCamera('eyes', new Vector3(0, config.eyeHeight - config.bodyHeight / 2, 0), scene);
    this.camera.parent = this.body;
    this.camera.minZ = config.nearClipMeters;
    this.camera.fov = config.fovRadians;
    this.camera.inputs.clear();
    this.bodyView=new PlayerBodyView(this.body,this.camera);
  }

  look(dx: number, dy: number): void {
    this.camera.rotation.y += dx * config.mouseRadiansPerPixel;
    const pitch = this.camera.rotation.x + dy * config.mouseRadiansPerPixel;
    this.camera.rotation.x = Math.min(1.45, Math.max(-1.45, pitch));
  }

  get feet(): Vector3 { return this.body.position.subtract(new Vector3(0,config.bodyHeight/2,0)); }
  private healthLimit:number=config.maxHealth;
  get maxHealth(): number { return this.healthLimit; }
  setHealthMultiplier(multiplier:number) {
    this.healthLimit=Math.round(config.maxHealth*multiplier);
    this.health=Math.min(this.health,this.healthLimit);
  }
  heal(fraction:number):boolean {
    return this.healPoints(Math.round(this.maxHealth*fraction));
  }
  healPoints(amount:number):boolean {
    if (this.isDead || this.health>=this.maxHealth || amount<=0) return false;
    this.health=Math.min(this.maxHealth,this.health+amount);
    return true;
  }
  get isDead(): boolean { return this.health<=0; }
  get isAlive(): boolean { return !this.isDead; }
  get eyes(): Vector3 { return this.feet.add(new Vector3(0,config.eyeHeight,0)); }
  get movementSpeedRatio(): number { return this.movementSpeedRatioValue; }
  invulnerable=false;
  takeDamage(amount: number): void { if(!this.invulnerable){
    this.health=Math.max(0,this.health-amount);
    observe?.({kind:'damage',target:this,after:this.health});
  } }

  get equipment(): PlayerEquipment {
    if (!this.equipmentValue) throw new Error('Player equipment has not been configured');
    return this.equipmentValue;
  }

  setEquipment(equipment: PlayerEquipment): void {
    if (this.equipmentValue) throw new Error('Player equipment can only be configured once');
    this.equipmentValue = equipment;
  }

  selectEquipment(id: EquipmentSlotId, primaryActionPressed: boolean): boolean {
    return this.equipment.select(id, primaryActionPressed);
  }

  stopMovement():void {
    this.bodyView.reset();
    this.horizontalVelocity.setAll(0);
    this.movementSpeed=0;
    this.movementSpeedRatioValue=0;
  }

  teleport(feet:Vector3):void {
    this.stopMovement();
    this.controller.setVelocity(Vector3.Zero());
    this.body.position.copyFrom(feet);
    this.body.position.y+=config.bodyHeight/2;
    this.controller.setPosition(this.body.position);
    this.body.computeWorldMatrix(true);
    this.camera.getViewMatrix(true);
  }

  move(strafe: number, forward: number, dt: number,
    blockers: readonly PlayerBlocker[] = [], speedMultiplier=1): void {
    if (dt <= 0) return;
    const yaw = this.camera.rotation.y;
    const inputLength=Math.hypot(strafe,forward);
    const targetSpeed=config.runSpeed*speedMultiplier*Math.min(1,inputLength);
    const speedDifference=targetSpeed-this.movementSpeed;
    const speedStep=(speedDifference>0 ? config.runAcceleration : config.runDeceleration)*dt;
    this.movementSpeed+=Math.sign(speedDifference)*Math.min(Math.abs(speedDifference),speedStep);
    if(inputLength>0.0001) {
      this.horizontalVelocity.x=(Math.cos(yaw)*strafe+Math.sin(yaw)*forward)/inputLength*this.movementSpeed;
      this.horizontalVelocity.z=(Math.cos(yaw)*forward-Math.sin(yaw)*strafe)/inputLength*this.movementSpeed;
    } else if(this.movementSpeed>0) {
      const previousSpeed=Math.hypot(this.horizontalVelocity.x,this.horizontalVelocity.z);
      if(previousSpeed>0) this.horizontalVelocity.scaleInPlace(this.movementSpeed/previousSpeed);
    } else {
      this.horizontalVelocity.setAll(0);
    }
    const support = this.controller.checkSupport(dt, Vector3.Down());
    const vy = support.supportedState === CharacterSupportedState.SUPPORTED
      ? 0 : this.controller.getVelocity().y + this.gravity.y * dt;
    const velocity = new Vector3(this.horizontalVelocity.x, vy, this.horizontalVelocity.z);
    limitPlayerVelocity(this.body.position, velocity, dt, blockers);
    this.controller.setVelocity(velocity);
    this.controller.integrate(dt, support, this.gravity);
    const next=this.controller.getPosition().clone();
    resolvePlayerContacts(this.body.position, next, blockers);
    const actualSpeedRatio=Math.min(1,
      Math.hypot(next.x-this.body.position.x,next.z-this.body.position.z)/(dt*config.runSpeed)
    );
    this.movementSpeedRatioValue=actualSpeedRatio<config.movementThresholdRatio ? 0 : actualSpeedRatio;
    this.bodyView.trackMotion(next.x-this.body.position.x,next.z-this.body.position.z,dt,support.averageSurfaceNormal);
    this.controller.setPosition(next);
    this.body.position.copyFrom(next);
  }

  updatePrimaryAction(pressed: boolean, enabled: boolean, timeSeconds: number, deltaSeconds: number,
    primaryPresses=0, allowAutoFire=false, primaryReleased=false): boolean {
    this.camera.getViewMatrix(true);
    const ray = this.camera.getForwardRay(undefined, undefined, this.camera.globalPosition);
    return this.equipment.updatePrimaryAction(pressed, enabled,
      { aimRay: ray, timeSeconds, deltaSeconds }, primaryPresses, allowAutoFire, primaryReleased);
  }

  cancelPrimaryAction(): void { this.equipmentValue?.cancelPrimaryAction(); }
}
