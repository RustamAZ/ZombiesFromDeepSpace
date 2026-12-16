import { Color3, Matrix, Mesh, StandardMaterial, Vector3, type FreeCamera } from '@babylonjs/core';
import { SceneGlow } from '../../../shared/rendering/SceneGlow';
import type { ArcadeVisual } from './ArcadeVisual';
import type { ArcadeHud } from './ArcadeHud';
import { ClawMap } from './ClawMap';
import type { PrizePile } from './PrizePile';
import { arcadeConfig } from './config';

const cfg=arcadeConfig.claw;

export class ClawConsole {
  readonly map:ClawMap;
  private readonly stick;
  private readonly button;
  private readonly restY;
  private readonly cap;
  private aspect=0;
  private readonly eye;
  private readonly yaw;
  private readonly start=new Vector3();
  private readonly angles=new Vector3();
  private initialFov=0;
  private elapsed=0;

  constructor(view:ArcadeVisual,private camera:FreeCamera,private hud:ArcadeHud) {
    this.map=new ClawMap(view);
    this.stick=view.node('Catcher_Stick');
    this.stick.rotationQuaternion=null;
    this.button=view.node('Catcher_Button');
    this.restY=this.button.position.y;
    this.cap=view.at('Catcher_Button',0,.144,0);
    this.eye=view.at('Star_Catcher',0,cfg.eyeHeightMeters,cfg.eyeDistanceMeters);
    const forward=view.at('Star_Catcher').subtract(this.eye);
    this.yaw=Math.atan2(forward.x,forward.z);
    // The rest of the cabinet shares its atlas with the room. Only light the neon inserts.
    for (const [name,color] of [['Catcher_Neon','#ff52e8'],['Catcher_Pixels','#43eaff'],['Catcher_Rings','#ffaf23']]) {
      const mesh=view.node(name);
      if (!(mesh instanceof Mesh)) continue;
      const mat=new StandardMaterial(name,mesh.getScene());
      mat.disableLighting=true;
      mat.backFaceCulling=false;
      mat.emissiveColor=Color3.FromHexString(color).toLinearSpace();
      mesh.material=mat;
      SceneGlow.forScene(mesh.getScene()).addFixture(mesh);
      mesh.onDisposeObservable.addOnce(()=>mat.dispose());
    }
  }

  enter(pile:PrizePile) {
    this.map.show(pile);
    const cam=this.camera;
    cam.getViewMatrix(true);
    this.start.copyFrom(cam.globalPosition);
    this.angles.copyFrom(cam.rotation);
    this.initialFov=cam.fov;
    this.elapsed=0;
    this.aspect=0;
    cam.parent=null;
    cam.position.copyFrom(this.start);
  }

  approach(dt:number) {
    const cam=this.camera;
    const aspect=cam.getEngine().getAspectRatio(cam);
    const fov=Math.max(cfg.fovRadians,2*Math.atan(1/aspect));
    if(this.aspect===aspect)return true;
    this.elapsed+=dt;
    const t=Math.min(1,this.elapsed/cfg.approachSeconds);
    const u=t*t*(3-2*t);
    Vector3.LerpToRef(this.start,this.eye,u,cam.position);
    cam.position.y+=.16*Math.sin(u*Math.PI);
    const delta=this.yaw-this.angles.y;
    cam.rotation.set(this.angles.x+(cfg.pitchRadians-this.angles.x)*u,
      this.angles.y+Math.atan2(Math.sin(delta),Math.cos(delta))*u,this.angles.z*(1-u));
    cam.fov=this.initialFov+(fov-this.initialFov)*u;
    if(t<1)return false;
    this.aspect=aspect;
    cam.getViewMatrix(true);
    cam.getProjectionMatrix(true);
    const point=Vector3.Project(this.cap,Matrix.IdentityReadOnly,cam.getTransformationMatrix(),cam.viewport);
    this.hud.touchTarget(point.x,point.y);
    return true;
  }

  tilt(dt:number,x:number,z:number) {
    const k=cfg.tiltRadians/Math.max(1,Math.hypot(x,z));
    const response=1-Math.exp(-dt*cfg.stickResponsePerSecond);
    const r=this.stick.rotation;
    r.z+=(-x*k-r.z)*response;
    r.x+=(-z*k-r.x)*response;
  }

  press(seconds:number) {
    const u=seconds/cfg.pressSeconds;
    const depth=Math.max(0,Math.min(1,u*4,(1-u)*2));
    this.button.position.y=this.restY-cfg.pressDepthMeters*depth;
  }

  reset() {
    this.map.hide();
    this.stick.rotation.setAll(0);
    this.button.position.y=this.restY;
  }
}
