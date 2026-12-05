import {
  AbstractMesh, Color3, GlowLayer, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial,
  Quaternion, TransformNode, Vector3, type AnimationGroup, type Material, type Node, type Observer, type Skeleton
} from '@babylonjs/core';
import type { HeldItemView } from '../../../HeldItemView';
import { HeldItemSwitchPose } from '../../../view/heldItemSwitch/HeldItemSwitchPose';
import type { ModelInstance } from '../../../../../shared/models/ModelAsset';
import { vacuumVisualConfig } from '../config';

export interface VacuumPoseAngles {
  readonly x:number;
  readonly y:number;
  readonly z:number;
}

export interface VacuumPosePosition {
  readonly x:number;
  readonly y:number;
  readonly z:number;
}

type SuctionAnimationState='idle'|'starting'|'active';

export class VacuumView implements HeldItemView {
  private readonly root:TransformNode;
  private readonly switchPose=new HeldItemSwitchPose();
  private readonly content:TransformNode;
  private readonly poseRotation=new Vector3(
    vacuumVisualConfig.rotation.x,vacuumVisualConfig.rotation.y,vacuumVisualConfig.rotation.z
  );
  private readonly posePosition=new Vector3(
    vacuumVisualConfig.position.x,vacuumVisualConfig.position.y,vacuumVisualConfig.position.z
  );
  private positionCustomized=false;
  private suctionOrigin:TransformNode;
  private readonly fillMaterials:Material[]=[];
  private readonly suctionMaterials:Material[]=[];
  private readonly glow?:GlowLayer;
  private readonly animations:readonly AnimationGroup[];
  private readonly skeletons:readonly Skeleton[];
  private readonly headClip?:AnimationGroup;
  private readonly headPivot?:TransformNode;
  private readonly headRestPosition?:Vector3;
  private readonly headRestRotation?:Quaternion;
  private readonly idlePoseObserver:Observer<Scene>;
  private readonly buttonPivot?:TransformNode;
  private readonly buttonRestPosition?:Vector3;
  private readonly buttonPressedPosition?:Vector3;
  private buttonPress01=0;
  private transitionId=0;
  private suctionState:SuctionAnimationState='idle';
  private suctionGlow=0;

  constructor(private readonly scene:Scene,itemAnchor:Node,instance?:ModelInstance) {
    this.root=new TransformNode('held-vacuum',scene);
    this.root.parent=itemAnchor;
    this.content=new TransformNode('held-vacuum-content',scene);
    this.content.parent=this.root;
    this.suctionOrigin=new TransformNode('held-vacuum-suction-origin',scene);
    this.suctionOrigin.parent=this.content;
    this.animations=instance?.animations ?? [];
    this.skeletons=instance?.skeletons ?? [];

    if(instance) {
      for(const node of instance.roots) node.parent=this.content;
      this.content.scaling.setAll(vacuumVisualConfig.scale);
      // Babylon converts glTF to the scene's left-handed coordinates and reverses X.
      // Face the approved Blender pose toward the player while keeping its authored tilt.
      this.content.rotation.y=vacuumVisualConfig.modelYawRadians;
      const nodes=this.nodes(instance.roots);
      const marker=nodes.find(node=>this.originalName(node.name)===vacuumVisualConfig.suctionOriginNode);
      if(marker instanceof TransformNode)this.suctionOrigin=marker;
      const buttonPivot=nodes.find(node=>this.originalName(node.name)==='VacuumV2_ButtonPivot');
      const buttonRest=nodes.find(node=>this.originalName(node.name)==='VacuumV2_ButtonRestTarget');
      const buttonPressed=nodes.find(node=>this.originalName(node.name)==='VacuumV2_ButtonPressTarget');
      const headPivot=nodes.find(node=>this.originalName(node.name)==='VacuumV2_HeadPivot');
      if(headPivot instanceof TransformNode) {
        this.headPivot=headPivot;
        this.headRestPosition=headPivot.position.clone();
        this.headRestRotation=headPivot.rotationQuaternion?.clone() ?? Quaternion.Identity();
      }
      if(buttonPivot instanceof TransformNode && buttonRest instanceof TransformNode &&
        buttonPressed instanceof TransformNode) {
        this.buttonPivot=buttonPivot;
        this.buttonRestPosition=buttonRest.position.clone();
        this.buttonPressedPosition=buttonPressed.position.clone();
      }
      const meshes=nodes.filter((node):node is AbstractMesh=>node instanceof AbstractMesh);
      this.tuneImportedMaterials(meshes);
      this.collectMaterials(meshes);
      this.glow=new GlowLayer('held-vacuum-glow',scene,{blurKernelSize:16});
      this.glow.intensity=vacuumVisualConfig.glowIntensity;
      for(const mesh of meshes) {
        mesh.isPickable=false;
        mesh.checkCollisions=false;
        mesh.renderingGroupId=1;
        // The opaque body must write depth in the glow pass, otherwise lights behind
        // it are blurred over the surface as if the housing were transparent.
        if(mesh instanceof Mesh)this.glow.addIncludedOnlyMesh(mesh);
      }
    } else this.createFallback(scene);

    this.headClip=this.animations.find(group=>this.originalName(group.name)===vacuumVisualConfig.headClip);
    for(const animation of this.animations) {
      animation.stop(true);
    }
    // A stopped imported clip can leave its target at the last sampled (pressed) pose.
    // The rest marker is a sibling of the button pivot, so their local positions match.
    if(this.buttonPivot && this.buttonRestPosition)
      this.buttonPivot.position.copyFrom(this.buttonRestPosition);
    this.resetHeadPose();
    this.idlePoseObserver=scene.onAfterAnimationsObservable.add(()=>{
      if(this.suctionState==='idle')this.resetHeadPose();
    });
    this.setSuctionEmission(0);
    this.setFill(0);
  }

  get suctionPosition():Vector3 {
    this.root.computeWorldMatrix(true);
    this.content.computeWorldMatrix(true);
    this.suctionOrigin.computeWorldMatrix(true);
    return this.suctionOrigin.getAbsolutePosition().clone();
  }

  get buttonWorldPosition():Vector3|undefined {
    if(!this.buttonPivot)return undefined;
    this.buttonPivot.computeWorldMatrix(true);
    return this.buttonPivot.getAbsolutePosition().clone();
  }

  get isSuctionActive():boolean { return this.suctionState!=='idle'; }

  get poseAnglesDegrees():VacuumPoseAngles {
    const toDegrees=180/Math.PI;
    return {
      x:this.poseRotation.x*toDegrees,
      y:this.poseRotation.y*toDegrees,
      z:this.poseRotation.z*toDegrees
    };
  }

  setPoseAnglesDegrees(angles:VacuumPoseAngles):void {
    const toRadians=Math.PI/180;
    this.poseRotation.set(angles.x*toRadians,angles.y*toRadians,angles.z*toRadians);
    this.root.rotation.copyFrom(this.poseRotation);
  }

  get posePositionMeters():VacuumPosePosition {
    return {x:this.posePosition.x,y:this.posePosition.y,z:this.posePosition.z};
  }

  setPosePositionMeters(position:VacuumPosePosition):void {
    this.posePosition.set(position.x,position.y,position.z);
    this.positionCustomized=true;
    this.root.position.copyFrom(this.posePosition);
  }

  resetPosePosition():void {
    this.posePosition.set(
      vacuumVisualConfig.position.x,vacuumVisualConfig.position.y,vacuumVisualConfig.position.z
    );
    this.positionCustomized=false;
  }

  setVisible(visible:boolean):void {
    this.root.setEnabled(visible);
    if(this.glow)this.glow.isEnabled=visible;
    if(!visible)this.stopSuction();
  }

  setSwitchDepth(depth:number):void { this.switchPose.setDepth(depth); }

  startSuction():void {
    if(this.suctionState!=='idle')return;
    this.suctionState='starting';
    const transition=++this.transitionId;
    const {rest,pressed}=vacuumVisualConfig.animationFrames;
    this.playSegment(rest,pressed,false,transition,()=>{
      if(this.suctionState!=='starting')return;
      this.suctionState='active';
      this.playLoop(transition);
    });
  }

  stopSuction():void {
    if(this.suctionState==='idle')return;
    this.suctionState='idle';
    ++this.transitionId;
    this.headClip?.stop(true);
    if(this.headPivot)this.scene.stopAnimation(this.headPivot);
    this.resetHeadPose();
  }

  setFill(fill01:number):void {
    const activeCount=Math.ceil(Math.max(0,Math.min(1,fill01))*this.fillMaterials.length);
    this.fillMaterials.forEach((material,index)=>
      this.setEmission(material,index<activeCount,vacuumVisualConfig.fillEmissionIntensity)
    );
  }

  update(_deltaSeconds:number,aspectRatio:number):void {
    this.updateButton(_deltaSeconds);
    const targetGlow=this.suctionState==='idle' ? 0 : 1;
    if(this.suctionGlow!==targetGlow) {
      const fadeSeconds=this.suctionState!=='idle' ? vacuumVisualConfig.glowFadeInSeconds : vacuumVisualConfig.glowFadeOutSeconds;
      const step=Math.max(0,_deltaSeconds)/fadeSeconds;
      this.suctionGlow=this.suctionState!=='idle'
        ? Math.min(1,this.suctionGlow+step)
        : Math.max(0,this.suctionGlow-step);
      this.setSuctionEmission(this.suctionGlow);
    }
    this.root.position.set(
      this.positionCustomized || aspectRatio>=1
        ? this.posePosition.x : Math.min(this.posePosition.x,aspectRatio*0.40),
      this.posePosition.y,
      this.posePosition.z
    );
    this.root.rotation.copyFrom(this.poseRotation);
    this.switchPose.apply(this.root);
  }

  dispose():void {
    ++this.transitionId;
    this.scene.onAfterAnimationsObservable.remove(this.idlePoseObserver);
    for(const animation of this.animations)animation.dispose();
    for(const skeleton of this.skeletons)skeleton.dispose();
    this.glow?.dispose();
    this.root.dispose(false,true);
  }

  private playLoop(transition:number):void {
    if(this.suctionState!=='active' || transition!==this.transitionId)return;
    const {pressed,release}=vacuumVisualConfig.animationFrames;
    this.playSegment(pressed,release,true,transition);
  }

  private playSegment(from:number,to:number,loop:boolean,transition:number,onEnd?:()=>void):void {
    const signal=this.headClip;
    signal?.stop(true);
    signal?.start(loop,1,this.exportFrame(signal,from),this.exportFrame(signal,to),false);
    if(!loop && onEnd) {
      if(signal)signal.onAnimationGroupEndObservable.addOnce(()=>{
        if(transition===this.transitionId)onEnd();
      });
      else onEnd();
    }
  }

  private exportFrame(clip:AnimationGroup,sourceFrame:number):number {
    const {rest,last}=vacuumVisualConfig.animationFrames;
    return clip.from+(sourceFrame-rest)*(clip.to-clip.from)/(last-rest);
  }

  private updateButton(deltaSeconds:number):void {
    if(!this.buttonPivot || !this.buttonRestPosition || !this.buttonPressedPosition)return;
    const duration=this.suctionState!=='idle'
      ? vacuumVisualConfig.buttonPressSeconds : vacuumVisualConfig.buttonReleaseSeconds;
    const step=Math.max(0,deltaSeconds)/duration;
    this.buttonPress01=this.suctionState!=='idle'
      ? Math.min(1,this.buttonPress01+step) : Math.max(0,this.buttonPress01-step);
    Vector3.LerpToRef(this.buttonRestPosition,this.buttonPressedPosition,
      this.buttonPress01,this.buttonPivot.position);
  }

  private resetHeadPose():void {
    if(!this.headPivot || !this.headRestPosition || !this.headRestRotation)return;
    this.headPivot.position.copyFrom(this.headRestPosition);
    this.headPivot.rotationQuaternion ??= Quaternion.Identity();
    this.headPivot.rotationQuaternion.copyFrom(this.headRestRotation);
  }

  private setSuctionEmission(amount:number):void {
    for(const material of this.suctionMaterials)
      this.setEmission(material,amount>0,amount*vacuumVisualConfig.suctionEmissionIntensity);
  }

  private setEmission(material:Material,active:boolean,intensity:number):void {
    const color=active ? Color3.FromHexString('#52F5FF').toLinearSpace(true) : Color3.Black();
    if(material instanceof PBRMaterial) {
      material.emissiveColor.copyFrom(color);
      material.emissiveIntensity=active ? intensity : 0;
    } else if(material instanceof StandardMaterial) material.emissiveColor.copyFrom(color.scale(intensity));
  }

  private tuneImportedMaterials(meshes:readonly AbstractMesh[]):void {
    const materials=new Set(meshes.map(mesh=>mesh.material));
    for(const material of materials)
      if(material instanceof PBRMaterial)material.directIntensity=vacuumVisualConfig.directLightIntensity;
  }

  private collectMaterials(meshes:readonly AbstractMesh[]):void {
    const fills=new Map<number,Material>();
    const suction=new Set<Material>();
    for(const mesh of meshes) {
      const material=mesh.material;
      if(!material)continue;
      const fill=/V2_Fill_0?([123])/.exec(material.name);
      if(fill)fills.set(Number(fill[1]),material);
      if(material.name.includes('V2_SuctionIndicator'))suction.add(material);
    }
    this.fillMaterials.push(...[...fills.entries()].sort(([a],[b])=>a-b).map(([,material])=>material));
    this.suctionMaterials.push(...suction);
    for(const material of [...this.fillMaterials,...this.suctionMaterials])this.setIndicatorBase(material);
  }

  private setIndicatorBase(material:Material):void {
    const offColor=Color3.FromHexString(
      material.name.includes('V2_SuctionIndicator_GrayBody')
        ? vacuumVisualConfig.bodyStatusOffColor : '#24313D'
    ).toLinearSpace(true);
    if(material instanceof PBRMaterial) {
      material.albedoColor.copyFrom(offColor);
      material.metallic=0;
      material.roughness=0.65;
    } else if(material instanceof StandardMaterial)material.diffuseColor.copyFrom(offColor);
  }

  private originalName(name:string):string {
    const separator=name.lastIndexOf('-');
    return separator>=0 ? name.slice(separator+1) : name;
  }

  private nodes(roots:readonly Node[]):Node[] {
    const result:Node[]=[];
    for(const root of roots)result.push(root,...root.getDescendants(false));
    return [...new Set(result)];
  }

  private createFallback(scene:Scene):void {
    const body=MeshBuilder.CreateBox('vacuum-fallback',{width:0.28,height:0.55,depth:0.16},scene);
    body.parent=this.content;
    body.position.y=0.27;
    const material=new StandardMaterial('vacuum-fallback-material',scene);
    material.diffuseColor=Color3.FromHexString('#E8D4B4');
    material.specularColor=Color3.Black();
    body.material=material;
    body.isPickable=false;
    this.suctionOrigin.position.set(0,0.55,0.08);
  }
}
