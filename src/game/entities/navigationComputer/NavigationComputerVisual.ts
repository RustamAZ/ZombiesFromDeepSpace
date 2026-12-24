import { type AssetContainer, Color3, DynamicTexture, MeshBuilder, PBRMaterial, type Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { languageSettings, type Language } from '../../data/settings/LanguageSettings';
import { mountLocalizedSign } from '../../shared/rendering/LocalizedSign';
import { planetArtUrl } from '../../shared/rendering/planetArt';
import type { NavigationComputer } from './NavigationComputer';
import { navigationComputerConfig as config } from './config';

export class NavigationComputerVisual {
  private readonly screen;
  private readonly sign;
  private readonly texture:DynamicTexture;
  private readonly planet=new Image();
  private readonly unsubscribeLanguage;
  private readonly unsubscribeTravel;
  private readonly unsubscribeRender;
  private language:Language='ru';

  constructor(scene:Scene,asset:AssetContainer,private readonly computer:NavigationComputer) {
    asset.addAllToScene();
    asset.meshes[0].position.copyFrom(computer.origin);
    for(const mesh of asset.meshes){
      mesh.isPickable=false;
      if(mesh.material instanceof PBRMaterial)mesh.material.unlit=true;
      mesh.freezeWorldMatrix();
    }
    const header=asset.transformNodes.find(node=>node.name==='Navigation_HeaderAnchor');
    if(!header)throw new Error('Missing navigation header anchor');
    this.sign=mountLocalizedSign(header,'navigation');
    const {width,height,y,z}=config.screen;
    const screen=this.screen=MeshBuilder.CreatePlane('Navigation display',{width,height},scene);
    screen.position.copyFrom(computer.origin.add(new Vector3(0,y,z)));
    screen.rotation.y=Math.PI;
    screen.isPickable=false;
    screen.freezeWorldMatrix();
    const material=new StandardMaterial('Navigation glass',scene);
    this.texture=new DynamicTexture('Current orbit',{width:1024,height:512},scene,true);
    material.diffuseTexture=this.texture;
    material.disableLighting=true;
    material.emissiveColor=Color3.White();
    screen.material=material;
    // Several jumps may occur before the next 3D frame. Upload only the final orbit.
    let dirty=false;
    this.planet.onload=()=>{dirty=true;};
    this.unsubscribeTravel=computer.travel.subscribe(()=>{dirty=true;});
    // The initial upload must precede scene.whenReadyAsync().
    this.unsubscribeLanguage=languageSettings.subscribe(lang=>{this.language=lang;this.draw();});
    const observer=scene.onBeforeRenderObservable.add(()=>{
      if(!dirty)return;
      this.draw();
      dirty=false;
    });
    this.unsubscribeRender=()=>observer.remove();
  }

  private draw() {
    const {current,system}=this.computer.travel;
    const c=this.texture.getContext() as CanvasRenderingContext2D;
    const bg=c.createRadialGradient(252,256,40,252,256,730);
    bg.addColorStop(0,'#13628a');bg.addColorStop(.52,'#09354e');bg.addColorStop(1,'#061b32');
    c.fillStyle=bg;c.fillRect(0,0,1024,512);
    c.fillStyle='#73edff14';
    for(let i=0;i<1024;i+=64){c.fillRect(i,0,2,512);c.fillRect(0,i,1024,2);}
    for(let i=1;i<110;i++){
      const x=(i*371)%1024,y=(i*i*77)%511,r=i%7===0?6:2;
      c.fillStyle=x<505?'#98faffbf':'#98faff55';
      c.fillRect(x-r,y-1,r*2,2);c.fillRect(x-1,y-r,2,r*2);
    }
    c.strokeStyle='#4de6e7a1';c.lineWidth=3;
    c.beginPath();c.arc(252,256,210,0,Math.PI*2);c.stroke();
    const url=planetArtUrl(current.type);
    if(this.planet.getAttribute('src')!==url)this.planet.src=url;
    if(this.planet.complete && this.planet.naturalWidth)c.drawImage(this.planet,32,36,440,440);
    c.fillStyle='#58fff2';c.font='bold 34px sans-serif';
    c.fillText(this.language==='ru'?'ТЕКУЩАЯ ОРБИТА':'CURRENT ORBIT',526,117);
    c.fillStyle='#fff7da';c.font='900 96px sans-serif';c.fillText(current.name,521,232,464);
    c.fillStyle='#31657a';c.fillRect(527,268,450,5);
    c.fillStyle='#98ccdd';c.font='bold 30px sans-serif';
    c.fillText(this.language==='ru'?'СИСТЕМА':'SYSTEM',526,333);
    c.fillStyle='#ffca50';c.font='bold 58px sans-serif';c.fillText(system.name,523,409,355);
    c.fillText('»',922,410);
    this.texture.update();
  }

  dispose() {
    this.planet.onload=null;
    this.unsubscribeTravel();this.unsubscribeLanguage();this.unsubscribeRender();
    this.sign.dispose();
    this.screen.dispose(false,true);
  }
}
