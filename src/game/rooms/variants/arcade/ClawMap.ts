import { DynamicTexture, MeshBuilder, Scalar, StandardMaterial } from '@babylonjs/core';
import type { ArcadeVisual } from './ArcadeVisual';
import type { PrizePile } from './PrizePile';
import { arcadeConfig } from './config';

const cfg=arcadeConfig.claw;
const width=384,height=192;
// Top view in cabinet space. Positive Z points towards the player.
const scale=(width-32)/(2*cfg.glassHalfWidthMeters);
const mapX=(x:number)=>width/2+x*scale;
const mapY=(z:number)=>height/2+(z-.064)*scale;

export class ClawMap {
  private readonly idle;
  private readonly screen;
  private readonly texture;
  private readonly carriage;
  private readonly rail;
  private elapsed=0;
  private lastX=NaN;
  private lastZ=NaN;

  constructor(view:ArcadeVisual) {
    this.idle=view.node('Catcher_Pixels');
    this.carriage=view.node('Claw_X');
    this.rail=view.node('Claw_Y');
    const display=view.node('Catcher_Display');
    const scene=display.getScene();
    const face=this.screen=MeshBuilder.CreatePlane('Catcher_Map',{width:.841,height:.588},scene);
    face.parent=display;
    face.position.y=.191;
    face.rotation.x=-Math.PI/2;
    face.isPickable=false;
    face.setEnabled(false);
    const texture=this.texture=new DynamicTexture('claw-map',{width,height},scene,false);
    texture.hasAlpha=true;
    // The scene waits for its textures before the player can enter the booth.
    texture.update();
    const mat=new StandardMaterial('claw-lcd',scene);
    mat.disableLighting=true;
    mat.backFaceCulling=false;
    mat.emissiveTexture=texture;
    mat.opacityTexture=texture;
    face.material=mat;
    face.onDisposeObservable.addOnce(()=>{
      mat.dispose();
      texture.dispose();
    });
  }

  show(pile:PrizePile) {
    this.idle.setEnabled(false);
    this.screen.setEnabled(true);
    this.elapsed=1;
    this.update(0,pile);
  }

  hide() {
    this.screen.setEnabled(false);
    this.idle.setEnabled(true);
  }

  update(dt:number,pile:PrizePile) {
    const x=this.carriage.position.x,z=this.rail.position.z;
    this.elapsed+=dt;
    if(x===this.lastX && z===this.lastZ && this.elapsed<.12)return;
    this.elapsed=0;
    this.lastX=x;
    this.lastZ=z;
    const c=this.texture.getContext() as CanvasRenderingContext2D;
    c.clearRect(0,0,width,height);
    c.beginPath();
    c.roundRect(2,2,width-4,height-4,20);
    c.fillStyle='#190f32';
    c.fill();
    c.strokeStyle='#48ebff';
    c.lineWidth=4;
    c.stroke();

    // The prize chute and the dots share the same scale as the grab radius.
    const size=.68*scale;
    c.beginPath();
    c.roundRect(mapX(cfg.chuteX)-size/2,mapY(cfg.chuteZ)-size/2,size,size,10);
    c.fillStyle='#133358';
    c.fill();
    c.stroke();
    c.fillStyle='#ff97ef';
    pile.project(p=>{
      c.globalAlpha=Scalar.Clamp(p.y-1.08,.4,1);
      c.beginPath();
      c.arc(mapX(p.x),mapY(p.z),cfg.toyMarkerRadiusMeters*scale,0,Math.PI*2);
      c.fill();
    });
    c.globalAlpha=1;
    // Keep the entire stroke outside the playable circle, including the dark outline.
    const radius=cfg.grabRadiusMeters*scale;
    const line=5;
    c.beginPath();
    c.arc(mapX(x),mapY(z),radius+line,0,Math.PI*2);
    c.strokeStyle='#381437';
    c.lineWidth=line+4;
    c.stroke();
    c.beginPath();
    c.arc(mapX(x),mapY(z),radius+line/2,0,Math.PI*2);
    c.strokeStyle='#ffdf43';
    c.lineWidth=line;
    c.stroke();
    c.beginPath();
    c.arc(mapX(x),mapY(z),5,0,Math.PI*2);
    c.fillStyle='white';
    c.fill();
    this.texture.update();
  }
}
