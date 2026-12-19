// One promotion per section of the landing queue, with no duplicate slots.
export function eliteSlots(total:number, bosses:number, random:()=>number=Math.random):number[] {
  if (!Number.isInteger(bosses) || bosses<0 || bosses>total) throw new RangeError('Invalid boss count');
  return Array.from({length:bosses},(_,i)=>{
    const start=Math.floor(i*total/bosses);
    const end=Math.floor((i+1)*total/bosses);
    return start+Math.floor(random()*(end-start));
  });
}
