// Run with Node and Froxel 0.4+ (set FROXEL to its executable if not on PATH).
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
const editor = spawn(process.env.FROXEL || 'froxel', ['mcp'], {
  windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
});
const lines = createInterface({input:editor.stdout})[Symbol.asyncIterator]();
let seq = 0;
async function request(method, params) {
  const id = ++seq;
  editor.stdin.write(JSON.stringify({jsonrpc:'2.0', id, method, params})+'\n');
  while (true) {
    const line = await lines.next();
    if (line.done) throw Error('Froxel closed before '+method);
    const msg = JSON.parse(line.value);
    if (msg.id !== id) continue;
    if (msg.error || msg.result.isError) throw Error(JSON.stringify(msg.error || msg.result.content));
    return msg.result;
  }
}
export const tool = (name, args={}) => request('tools/call', {name,arguments:args});

export const diff = (a,b) => a.map((v,i)=>v-b[i]);
export function rotation(pitch,roll,yaw) {
  const [a,b,c]=[pitch,roll,yaw].map(x=>x*Math.PI/360);
  const [u,v,w]=[a,b,c].map(Math.cos), [x,y,z]=[a,b,c].map(Math.sin);
  return [x*v*w-u*y*z, u*y*w+x*v*z, u*v*z-x*y*w, u*v*w+x*y*z];
}
export async function begin() {
  await request('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'kubotseh',version:'1'}});
  editor.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  await tool('new_document');
}
export function close() { editor.stdin.end(); }
