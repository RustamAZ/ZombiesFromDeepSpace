import type { Vector3 } from '@babylonjs/core';
import type { Enemy, EnemyTarget } from '../../../entities/enemies/Enemy';
import { cryoConfig as cfg, halfWidthAt } from './config';

const {player,enemies}=cfg;

export class ColdField {
  private readonly exposure=new Map<Enemy,number>();
  private damageTime=0;
  playerEffect?:typeof player.idle | typeof player.active;

  constructor(private readonly center:Vector3,private readonly population:readonly Enemy[]) {}

  private inside(p:Readonly<Vector3>) {
    const z=p.z-this.center.z;
    return Math.abs(z)<cfg.length/2 && Math.abs(p.x-this.center.x)<halfWidthAt(z);
  }

  update(dt:number,active:boolean,actor:EnemyTarget) {
    this.playerEffect=this.inside(actor.feet) ? (active ? player.active : player.idle) : undefined;
    if (active && this.playerEffect && actor.isAlive) {
      this.damageTime+=dt;
      while (this.damageTime>=player.intervalSeconds) {
        this.damageTime-=player.intervalSeconds;
        actor.takeDamage(player.damage);
      }
    } else this.damageTime=0;

    for (const enemy of this.exposure.keys()) {
      if (!active || enemy.state==='dead' || !this.inside(enemy.position) || !this.population.includes(enemy)) {
        this.exposure.delete(enemy);
        if (enemy.state!=='dead') enemy.setChill?.(0,1);
      }
    }
    if (!active) return;
    for (const enemy of this.population) {
      if (enemy.state==='dead' || !this.inside(enemy.position)) continue;
      const t=(this.exposure.get(enemy) ?? 0)+dt;
      this.exposure.set(enemy,t);
      if (t>=enemies.iceSeconds) {
        const cycle=(t-enemies.iceSeconds)%(enemies.frozenSeconds+enemies.thawedSeconds);
        if (cycle<enemies.frozenSeconds) enemy.setChill?.(3,0);
        else enemy.setChill?.(0,1);
      } else if (t>=enemies.mediumSeconds) enemy.setChill?.(2,enemies.mediumSpeed);
      else if (t>=enemies.lightSeconds) enemy.setChill?.(1,enemies.lightSpeed);
    }
  }

  stop() {
    this.damageTime=0;
    this.playerEffect=undefined;
    for (const enemy of this.exposure.keys()) if (enemy.state!=='dead') enemy.setChill?.(0,1);
    this.exposure.clear();
  }
}
