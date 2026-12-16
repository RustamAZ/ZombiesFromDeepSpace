const key='kubotseh-hud-style-v1';
export type HudStyleName='classic'|'ship';

class HudStyle {
  private style:HudStyleName='ship';

  constructor(){
    try { if(localStorage.getItem(key)==='classic')this.style='classic'; }
    catch { /* Use the default when storage is disabled. */ }
  }

  get current(){return this.style;}

  set(value:HudStyleName){
    this.style=value;
    try { localStorage.setItem(key,value); }
    catch { /* Keep the choice for the current session. */ }
  }
}

export const hudStyle=new HudStyle();
