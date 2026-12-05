export class TurretSightBudget {
  private remaining=0;
  constructor(private readonly checksPerFrame:number) {}
  beginFrame():void { this.remaining=this.checksPerFrame; }
  tryAcquire():boolean {
    if(this.remaining<=0)return false;
    --this.remaining;
    return true;
  }
}
