export class HealthComponent {
  private hp:number;
  constructor(readonly maximum:number, private readonly events:{
    damage?(remainingPercent:number):void; death():void; restore?():void
  }) { this.hp=maximum; }
  get current() { return this.hp; }
  get isAlive() { return this.hp>0; }
  heal() {
    if(!this.isAlive)return this.restore();
    this.hp=this.maximum;
    return true;
  }
  takeDamage(amount:number) {
    if (!this.isAlive || !(amount>0)) return;
    this.hp=Math.max(0,this.hp-amount);
    this.events.damage?.(100*this.hp/this.maximum);
    if (!this.hp) this.events.death();
  }
  restore() {
    if (this.isAlive || !this.events.restore) return false;
    this.hp=this.maximum;
    this.events.restore();
    return true;
  }
}
