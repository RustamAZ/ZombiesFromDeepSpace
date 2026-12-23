import { Color4, DynamicTexture, ParticleSystem, Vector3, type Scene } from '@babylonjs/core';

export function conveyorSmoke(scene:Scene,emitter:Vector3) {
  const texture=new DynamicTexture('feeder-smoke-puff',64,scene,false);
  texture.hasAlpha=true;
  const ctx=texture.getContext();
  const fade=ctx.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0,'white');
  fade.addColorStop(.55,'rgba(255,255,255,.7)');
  fade.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,64,64);
  texture.update();

  const smoke=new ParticleSystem('feeder-smoke',12,scene);
  smoke.particleTexture=texture;
  smoke.blendMode=ParticleSystem.BLENDMODE_STANDARD;
  smoke.emitter=emitter;
  smoke.createBoxEmitter(new Vector3(-.12,.8,-.08),new Vector3(.22,1,.09),
    new Vector3(-.08,0,-.05),new Vector3(.08,0,.05));
  smoke.updateSpeed=1/60;
  smoke.emitRate=6;
  smoke.minLifeTime=1.35;
  smoke.maxLifeTime=1.95;
  smoke.addSizeGradient(0,.15).addSizeGradient(.45,.53).addSizeGradient(1,.93);
  smoke.addColorGradient(0,new Color4(.15,.12,.17,.85))
    .addColorGradient(.45,new Color4(.24,.22,.29,.57))
    .addColorGradient(1,new Color4(.49,.46,.54,0));
  return smoke;
}
