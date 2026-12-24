import type { InteractionActions } from '../systems/interaction/InteractionActions';
import { Matrix, Scene, Vector3, type Viewport } from '@babylonjs/core';
import type { Workshop } from '../scenes/workshop/Workshop';
import { WorldInteractionPanel, type InteractionAction } from './WorldInteractionPanel';
import { ActivitySigns } from './activitySigns/ActivitySigns';
import { texts } from './texts';
import { languageSettings } from '../data/settings/LanguageSettings';
import { hudTexts } from '../data/localization/hudTexts';

const maxLabelDistance=16;
const closeLabelDistance=2.5;

type Projection={
  eye:Vector3;
  rect:DOMRect;
  width:number;
  height:number;
  viewport:Viewport;
  forward:Vector3;
  roomId:string;
};
export class WorldLabelsOverlay {
  private t=hudTexts.ru;
  private readonly unsubscribe=languageSettings.subscribe(code=>{this.t=hudTexts[code];});
  private readonly signs:ActivitySigns;
  private readonly slotLabels:HTMLDivElement[]=[];
  private readonly passengerLabel:HTMLDivElement;
  private readonly doorPanels:WorldInteractionPanel[]=[];
  private readonly turretPanels:WorldInteractionPanel[]=[];
  private readonly cleanupPanels:WorldInteractionPanel[]=[];
  private readonly airlockButtonPanel?:WorldInteractionPanel;
  private readonly airlockChamberPanel?:WorldInteractionPanel;
  private readonly airlockDoorPanel?:WorldInteractionPanel;
  private readonly modulePanel:WorldInteractionPanel;
  private noticeTime=0;

  constructor(private readonly scene:Scene,private readonly workshop:Workshop) {
    this.modulePanel=new WorldInteractionPanel(scene);
    this.signs=new ActivitySigns(scene,workshop);
    this.passengerLabel=this.createLabel('passenger-speech');
    this.passengerLabel.hidden=true;
    this.syncPanels();
    if(workshop.trashAirlock) {
      this.airlockButtonPanel=new WorldInteractionPanel(scene);
      this.airlockChamberPanel=new WorldInteractionPanel(scene);
      this.airlockDoorPanel=new WorldInteractionPanel(scene);
    }
  }

  private syncPanels():void {
    this.resizePanels(this.doorPanels,this.workshop.placedDoors.length);
    this.resizePanels(this.cleanupPanels,this.workshop.placedCleanupButtons.length);
    this.resizePanels(this.turretPanels,this.workshop.placedTurrets.length);
  }

  private resizePanels(panels:WorldInteractionPanel[],count:number):void {
    while(panels.length>count){
      panels.pop()!.dispose();
    }
    while(panels.length<count){
      panels.push(new WorldInteractionPanel(this.scene));
    }
  }

  update(playerPosition:Vector3,interaction:InteractionActions,touch=false,editingRoom?:string):void {
    if(touch){
      const {ePosition,eLabel,notice}=interaction;
      interaction={notice:notice ?? (ePosition && eLabel?{position:ePosition,label:eLabel}:undefined)};
    }
    this.syncPanels();
    const camera=this.scene.activeCamera;
    const canvas=this.scene.getEngine().getRenderingCanvas();
    if (!camera || !canvas) return;
    const rect=canvas.getBoundingClientRect();
    const width=this.scene.getEngine().getRenderWidth();
    const height=this.scene.getEngine().getRenderHeight();
    camera.getViewMatrix(true);
    const eye=camera.globalPosition;
    const projection:Projection={rect,width,height,
      eye,viewport:camera.viewport.toGlobal(width,height),forward:camera.getForwardRay().direction,
      roomId:this.workshop.layout.nearestRoomId(eye.x,eye.z)};
    let slots=0;
    if(editingRoom===projection.roomId){
      for(const cell of this.workshop.defenses.slots){
        if(cell.roomId!==editingRoom)continue;
        const label=this.slotLabels[slots]??=this.createLabel('sb-slot');
        this.place(label,'#'+(++slots),cell.position.add(new Vector3(0,.35,0)),projection);
      }
    }
    for(let i=slots;i<this.slotLabels.length;i++)this.slotLabels[i].hidden=true;
    const canPurchase=this.workshop.waves.canPurchase;
    this.noticeTime+=Math.min(0.05,this.scene.getEngine().getDeltaTime()/1000);
    const isSelected=(position:Vector3|undefined,anchor:Vector3)=>
      !!position && Vector3.DistanceSquared(position,anchor)<0.01;
    const button=interaction.e;
    if (button==='navigate' && interaction.ePosition) {
      this.modulePanel.showFacing(interaction.ePosition,playerPosition,-.74,.5,[{key:'E',label:this.t.navigate}]);
    } else if ((button==='station' || button==='takePrize' || button==='ingredient' || button==='sellBurger' || button==='harvest' || button==='replant' || button==='buyWall' || button==='drink' || button==='takeWall') && interaction.ePosition) {
      const cost=interaction.buyCost;
      this.modulePanel.showFacing(interaction.ePosition,playerPosition,.48,.45,
        [{key:'E',label:interaction.eLabel ?? texts.interactE[button],cost,affordable:cost===undefined || cost<=this.workshop.optionalPurchaseCoins}]);
    } else if (interaction.notice) {
      this.modulePanel.showFacingNotice(interaction.notice.position,playerPosition,.48,.45,interaction.notice.label);
    } else if (interaction.q==='installWall' && interaction.qPosition) {
      this.modulePanel.showFacing(interaction.qPosition,playerPosition,1.34,.15,[{key:'Q',label:texts.interactQ.installWall}]);
    } else this.modulePanel.showFacing(playerPosition,playerPosition,0,0,[]);
    const eAction:InteractionAction|undefined=interaction.e
      ? {key:'E',label:texts.interactE[interaction.e]} : undefined;
    const qAction:InteractionAction|undefined=interaction.q
      ? {key:'Q',label:texts.interactQ[interaction.q],cost:interaction.cost,
        affordable:interaction.cost===undefined || this.workshop.runProfile.coins>=interaction.cost} : undefined;

    this.signs.update(eye,projection.roomId,this.noticeTime);
    const airlock=this.workshop.trashAirlock;
    if(airlock) {
      const launch=interaction.e==='launch' && isSelected(interaction.ePosition,airlock.buttonPosition);
      const unload=interaction.e==='unload' && isSelected(interaction.ePosition,airlock.chamberTarget);
      const door=(interaction.e==='open' || interaction.e==='close') &&
        isSelected(interaction.ePosition,airlock.innerDoor.position);
      this.airlockButtonPanel?.showFacing(airlock.buttonPosition,playerPosition,0.25,0.25,
        launch && eAction ? [eAction] : []);
      this.airlockChamberPanel?.showFacing(airlock.chamberTarget,playerPosition,0.6,0.4,
        unload && eAction ? [eAction] : []);
      this.airlockDoorPanel?.showFacing(airlock.innerDoor.position,playerPosition,1.05,0.35,
        door && eAction ? [eAction] : []);
    }
    const speech=this.workshop.delivery?.passengerSpeech;
    if(speech){
      this.passengerLabel.classList.toggle('urgent',speech.line==='passengerHelp');
      this.place(this.passengerLabel,speech.glyphs ?? this.t[speech.line],speech.position,projection);
    }else if(!this.passengerLabel.hidden)this.passengerLabel.hidden=true;
    const doorActions=canPurchase && (interaction.e==='open' || interaction.e==='close') && eAction ? [eAction] : [];
    const doorAnchor=interaction.e==='open' || interaction.e==='close' ? interaction.ePosition : undefined;
    this.workshop.placedDoors.forEach((door,i)=>{
      const selected=doorAnchor && isSelected(doorAnchor,door.position);
      this.doorPanels[i].showDoor(door,playerPosition,selected ? doorActions : []);
    });
    this.workshop.placedTurrets.forEach((turret,i)=>{
      const actions:InteractionAction[]=[];
      if (canPurchase && qAction && isSelected(interaction.qPosition,turret.position) &&
        interaction.q==='ammo') actions.push(qAction);
      if (canPurchase && interaction.r==='upgrade' && isSelected(interaction.rPosition,turret.position)) {
        const cost=interaction.upgradeCost!;
        actions.push({key:'R',label:texts.interactR.upgrade,cost,affordable:this.workshop.optionalPurchaseCoins>=cost});
      }
      this.turretPanels[i].showFacing(turret.position,playerPosition,1.1,0.85,actions);
    });
    this.workshop.placedCleanupButtons.forEach((button,i)=>{
      const selected=canPurchase && interaction.e==='cleanup' &&
        isSelected(interaction.ePosition,button.position);
      this.cleanupPanels[i].showFacing(button.position,playerPosition,1.3,0.62,
        selected && eAction ? [eAction] : []);
    });
  }

  dispose():void {
    this.unsubscribe();
    this.signs.dispose();
    for (const label of this.slotLabels) label.remove();
    this.passengerLabel.remove();
    for (const panel of [...this.doorPanels,...this.turretPanels,...this.cleanupPanels]) panel.dispose();
    this.airlockButtonPanel?.dispose(); this.airlockChamberPanel?.dispose();
    this.modulePanel.dispose();
    this.airlockDoorPanel?.dispose();
  }

  private createLabel(className:string):HTMLDivElement {
    const label=document.createElement('div');
    label.className=className;
    label.setAttribute('aria-hidden','true');
    document.querySelector('#workshop')!.append(label);
    return label;
  }

  private place(label:HTMLDivElement,text:string|undefined,point:Vector3,p:Projection):void {
    const offset=point.subtract(p.eye);
    const horizontalDistance=offset.x*offset.x+offset.z*offset.z;
    const close=horizontalDistance<=closeLabelDistance*closeLabelDistance;
    const facing=close ? offset.x*p.forward.x+offset.z*p.forward.z : Vector3.Dot(offset,p.forward);
    if (!text || horizontalDistance>maxLabelDistance*maxLabelDistance ||
      this.workshop.layout.nearestRoomId(point.x,point.z)!==p.roomId || facing<=0.01) {
      label.hidden=true;
      return;
    }
    const projected=Vector3.Project(point,Matrix.Identity(),this.scene.getTransformMatrix(),p.viewport);
    const offscreen=projected.z<0 || projected.z>1 || !Number.isFinite(projected.x) ||
      !Number.isFinite(projected.y) || projected.x<0 || projected.x>p.width ||
      projected.y<0 || projected.y>p.height;
    if (offscreen && !close) {
      label.hidden=true;
      return;
    }
    let screenX=projected.x;
    let screenY=projected.y;
    if (offscreen) {
      const eyeLevel=new Vector3(point.x,p.eye.y,point.z);
      const fallback=Vector3.Project(eyeLevel,Matrix.Identity(),this.scene.getTransformMatrix(),p.viewport);
      screenX=Number.isFinite(fallback.x) ? fallback.x : p.width/2;
      screenY=Number.isFinite(fallback.y) ? fallback.y-72 : 70;
    }
    label.hidden=false;
    if(label.textContent!==text)label.textContent=text;
    const marginX=Math.min(p.width/2,Math.max(24,label.offsetWidth/2+8));
    const marginY=Math.max(70,label.offsetHeight+8);
    const x=Math.max(marginX,Math.min(p.width-marginX,screenX));
    const y=Math.max(marginY,Math.min(p.height-90,screenY));
    label.style.left=`${x*p.rect.width/p.width}px`;
    label.style.top=`${y*p.rect.height/p.height}px`;
  }
}
