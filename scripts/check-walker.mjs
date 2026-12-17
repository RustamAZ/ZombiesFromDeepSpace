import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Bone, NullEngine, Scene, Skeleton, Vector3 } from '@babylonjs/core';
import { createServer } from 'vite';

const server=await createServer({configFile:false, logLevel:'error', appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true, watch:null, ws:false}});
const engine=new NullEngine();
try {
  const load=path=>server.ssrLoadModule('/src/game/'+path+'.ts');
  const {parseVox}=await load('systems/destruction/VoxAsset');
  const {zombieImportedVisualConfig:cfg}=await load('entities/enemies/Zombie/config');
  const {walkerRig,pivots,fallSeconds,depthCenter}=await load('entities/enemies/Zombie/view/walkerRig');
  const {ImportedZombieDamageVisual}=await load('entities/enemies/view/ImportedZombieDamageVisual');
  for(const version of ['v2','chef','tank']){
    const {joint:walkerJoint}=walkerRig(version);
    const model='public'+cfg.models[version];
    const bytes=readFileSync(model+'.glb');
    const end=20+bytes.readUInt32LE(12);
    const gltf=JSON.parse(bytes.toString('utf8',20,end));
    const names=gltf.skins[0].joints.map(i=>gltf.nodes[i].name);
    assert.deepEqual(new Set(names),new Set([...Object.keys(pivots),...(version==='v2'?[]:[version==='chef'?'Tomato':'Shield'])]));
    const clips=new Map(gltf.animations.map(a=>[a.name,a]));
    assert.deepEqual([...clips.keys()].sort(),['Attack','Death','Idle','Run']);
    function moves(clip,joint) {
      const {channels,samplers}=clips.get(clip);
      return channels.some(({target,sampler})=>{
        if(gltf.nodes[target.node].name!==joint)return false;
        const acc=gltf.accessors[samplers[sampler].output], view=gltf.bufferViews[acc.bufferView];
        const size=acc.type==='VEC4'?16:12, step=view.byteStride??size;
        const start=end+8+(view.byteOffset??0)+(acc.byteOffset??0);
        const first=bytes.subarray(start,start+size);
        for(let i=1;i<acc.count;i++){
          const pos=start+i*step;
          if(!first.equals(bytes.subarray(pos,pos+size)))return true;
        }
        return false;
      });
    }
    for(const side of ['R','L']){
      assert.ok(moves('Run','Leg_'+side) && !moves('Idle','Leg_'+side));
      assert.ok(moves('Attack','Arm_'+side));
    }
    for(const clip of ['Idle','Run'])for(const joint of ['Head','Eye_L','Eye_R','Lid_L','Lid_R','Tongue','Tip'])
      assert.ok(moves(clip,joint),clip+' should animate '+joint);

    for(const joint of ['Arm_L','Arm_R','Lid_L','Lid_R','Root'])assert.ok(moves('Death',joint));
    const duration=Math.max(...clips.get('Death').samplers.map(s=>gltf.accessors[s.input].max[0]));
    assert.ok(Math.abs(duration-fallSeconds)<.001);

    const vox=parseVox(Uint8Array.from(readFileSync(model+'.vox')).buffer);
    const cells=vox.voxels.map(({x,y,z,colorIndex})=>({x,y:z,z:y,colorIndex}));
    const bones=new Set(cells.filter(c=>cfg.coreColorIndices.includes(c.colorIndex)).map(walkerJoint));
    if(version!=='v2'){
      const prop=version==='chef'?'Tomato':'Shield';
      assert.ok(cells.some(c=>walkerJoint(c)===prop));
      assert.ok(!bones.has(prop),'Held gear must remain destructible');
      if(version==='chef')assert.ok(moves('Attack','Tomato'));
      else assert.ok(moves('Death','Shield'));
    }
    for(const part of ['Head','Body','Leg_R','Leg_L','Arm_R','Arm_L'])assert.ok(bones.has(part),part);
    // Check real cell corners, since a rotated fragment's bounding box can extend below the floor.
    const {collapseWalker}=await load('entities/enemies/Zombie/view/ImportedZombieAnatomy');
    let parts;
    collapseWalker({setPose(){},collapseRigidSegments(list){parts=list;}},Vector3.Zero(),0,1,true,version);
    assert.deepEqual(parts.map(p=>p.name).sort(),['Arm_L','Arm_R','Body','Head','Leg_L','Leg_R',...(version==='tank'?['Shield']:[])]);
    assert.ok(cells.every(({x,y,z})=>parts.filter(p=>p.select(x,y,z)).length===1));
    assert.ok(parts.filter(p=>p.name!=='Body').every(p=>Math.hypot(p.impulse.x,p.impulse.z)>.5));
    const lowest={};
    for(const part of parts){
      const {gridRotation:q,gridOffset,select,gridShift}=part;
      const halfHeight=[Vector3.Right(),Vector3.Up(),Vector3.Forward()]
        .reduce((sum,axis)=>sum+Math.abs(axis.applyRotationQuaternion(q).y)/2,0);
      let floor=Infinity;
      for(const {x,y,z} of cells){
        if(!select(x,y,z))continue;
        const pos=new Vector3(x-pivots.Root[0],y+.5,z-depthCenter);
        const shift=gridShift?.(x,y,z);
        if(shift)pos.addInPlace(shift);
        floor=Math.min(floor,pos.applyRotationQuaternion(q).y+gridOffset.y-halfHeight);
      }
      assert.ok(floor>-.01 && Number.isFinite(floor),part.name+' penetrates floor '+floor);
      lowest[part.name]=floor;
    }
    assert.ok(lowest.Head<.5 && lowest.Arm_L<.5 && lowest.Leg_L<.5,'Rest on cheek, arm and leg');
    const scene=new Scene(engine), skeleton=new Skeleton('walker','walker',scene);
    if(version==='chef'){
      const {chefConfig}=await load('entities/enemies/ChefZombie/config');
      const {EnemyShots}=await load('systems/projectiles/EnemyShots');
      const shots=new EnemyShots(scene);
      let damage=0;
      const target={eyes:new Vector3(0,1,5),isAlive:true,visibilityRadius:.4,takeDamage:n=>damage+=n};
      const fire=()=>shots.launch(new Vector3(0,1,0),target,chefConfig.damage,chefConfig.shot);
      fire();
      assert.ok(scene.getMeshByName('enemy-shot').isEnabled());
      shots.update(.1);
      assert.equal(damage,0);
      shots.update(1);
      assert.equal(damage,chefConfig.damage);
      fire();
      target.eyes.x=3;
      shots.update(2);
      assert.equal(damage,chefConfig.damage,'Tomato can be dodged');
      shots.dispose();
      assert.equal(scene.meshes.length,0);
    }
    names.forEach(name=>new Bone(name,skeleton));
    const skin=new ImportedZombieDamageVisual(scene,skeleton,vox.palette,walkerJoint);
    const compact=skin.compactGeometry(vox);
    assert.ok(compact.getTotalIndices()<gltf.accessors[gltf.meshes[0].primitives[0].indices].count);
    // Compare merged triangles with exposed voxel faces, including moving seams.
    const key=(x,y,z)=>[x,y,z].join(',');
    const grid=new Map(cells.map(c=>[key(c.x,c.y,c.z),walkerJoint(c)]));
    let expected=0;
    for(const c of cells)for(const d of [-1,1]){
      const {x,y,z}=c;
      for(const k of [key(x+d,y,z),key(x,y+d,z),key(x,y,z+d)])
        if(grid.get(k)!==walkerJoint(c))expected++;
    }
    skin.rebuild(cells);
    const indices=skin.mesh.getIndices(), positions=skin.mesh.getVerticesData('position');
    const normals=skin.mesh.getVerticesData('normal');
    const point=i=>Vector3.FromArray(positions,3*indices[i]);
    let area=0;
    for(let i=0;i<indices.length;i+=3){
      const a=point(i), cross=Vector3.Cross(point(i+1).subtract(a),point(i+2).subtract(a));
      const normal=Vector3.FromArray(normals,3*indices[i]);
      assert.ok(Vector3.Dot(cross,normal)>0);
      area+=cross.length()/2;
    }
    assert.equal(area,expected);
    assert.ok(skin.mesh.getTotalVertices()<expected*4);
    // Successive local holes must match a fresh build, with the shared LOD intact.
    const originalCount=compact.getTotalIndices();
    let remaining=cells;
    for(const center of [cells[250],cells[1700],cells[3000]]){
      remaining=remaining.filter(c=>Math.hypot(c.x-center.x,c.y-center.y,c.z-center.z)>3);
      skin.rebuild(remaining);
      const fresh=new ImportedZombieDamageVisual(scene,skeleton,vox.palette,walkerJoint);
      fresh.rebuild(remaining);
      for(const field of ['position','normal','matricesIndices','color'])
        assert.deepEqual(skin.mesh.getVerticesData(field),fresh.mesh.getVerticesData(field));
      fresh.dispose();
    }
    assert.equal(compact.getTotalIndices(),originalCount);
    console.log(version,'Walker clips, skeleton and merged shell OK',cells.length,'cells,',area,'exposed faces');
    skin.dispose();
    scene.dispose();
  }
} finally {
  engine.dispose();
  await server.close();
}
