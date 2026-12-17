// Shared by the Froxel prop and the airborne projectile. Centre is the throwing hand pivot.
export const tomatoColors=['#ed4531','#ff7042','#9d2332','#7ab129','#c2e74a'];
export function tomatoVoxels(put:(x:number,depth:number,height:number,color:number)=>void){
  for(let x=-3;x<=3;x++)for(let d=-3;d<=3;d++)for(let h=-3;h<=3;h++){
    if(x*x+d*d+h*h>14)continue;
    put(x,d,h,h<=-2||d>1 ? 2 : x<0&&h>=1&&d<0 ? 1 : 0);
  }
  for(let i=-2;i<=2;i++){ put(i,0,3,3); put(0,i,3,3); }
  put(0,0,4,4);
  put(1,0,4,4);
}
