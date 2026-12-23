import { Mesh, ShaderMaterial, VertexData, type AssetContainer, type Node } from '@babylonjs/core';

// Read the intact GLB, never the instance whose armour may already be on the floor.
export function repairGeometry(asset:AssetContainer) {
  const head=asset.transformNodes.find(n=>n.name==='Turret_Head_Pivot')!;
  const merge=(pivot:Node,upper:boolean)=>{
    const inverse=pivot.computeWorldMatrix(true).clone().invert();
    const [first,...rest]=asset.meshes
      .filter((m):m is Mesh=>m instanceof Mesh && m.getTotalVertices()>0 && m.isDescendantOf(head)===upper)
      .map(m=>{
        // The GLB mixes textured and flat-colour parts. Only the surface is needed here.
        const surface=new VertexData();
        surface.positions=m.getVerticesData('position',true,true);
        surface.normals=m.getVerticesData('normal',true,true);
        surface.indices=m.getIndices(true,true);
        return surface.transform(m.computeWorldMatrix(true).multiply(inverse));
      });
    return first.merge(rest);
  };
  const source=asset.meshes.find((m):m is Mesh=>m instanceof Mesh && m.getTotalVertices()>0)!;
  return {base:merge(asset.rootNodes[0],false),head:merge(head,true),sideOrientation:source.sideOrientation};
}

export function turretRepairPreview(data:ReturnType<typeof repairGeometry>,root:Node,head:Node) {
  const scene=root.getScene();
  const material=new ShaderMaterial('turret-repair',scene,{
    vertexSource:`
      precision highp float;
      attribute vec3 position, normal;
      uniform mat4 worldView, worldViewProjection;
      varying float facing;
      void main(){
        vec3 n=normalize(mat3(worldView)*normal);
        facing=abs(dot(n,normalize((worldView*vec4(position,1.)).xyz)));
        gl_Position=worldViewProjection*vec4(position,1.);
      }`,
    fragmentSource:`
      precision mediump float;
      varying float facing;
      void main(){
        float edge=pow(1.-clamp(facing,0.,1.),2.);
        float line=smoothstep(.72,1.,sin(gl_FragCoord.y*1.57));
        vec3 amber=mix(vec3(1.,.61,.12),vec3(1.,.97,.65),edge+.22*line);
        gl_FragColor=vec4(amber,.39+.38*edge+.12*line);
      }`
  },{attributes:['position','normal'],uniforms:['worldView','worldViewProjection'],needAlphaBlending:true});
  material.needDepthPrePass=true;
  material.zOffset=-2;
  // Follow the installed base and the upgraded yaw pivot, above the death and recoil tracks.
  const part=(parent:Node,geometry:VertexData)=>{
    const mesh=new Mesh('turret-repair-preview',scene);
    geometry.applyToMesh(mesh);
    mesh.parent=parent;
    mesh.sideOrientation=data.sideOrientation;
    mesh.material=material;
    mesh.isPickable=false;
    return mesh;
  };
  const parts=[part(root,data.base),part(head,data.head)];
  return (visible:boolean)=>{
    for(const mesh of parts)if(mesh.isEnabled(false)!==visible)mesh.setEnabled(visible);
  };
}
