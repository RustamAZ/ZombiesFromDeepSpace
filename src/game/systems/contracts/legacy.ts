import type { Attack } from './config';

// Read-only translation of the original 1–10 save ids. Never choose from this list for new maps.
export const legacyAttacks:readonly Attack[]=[
  {danger:1,type:'horde',scenario:'scouts'},
  {danger:2,type:'chefs',scenario:'kitchen'},
  {danger:3,type:'chefs',scenario:'crowd'},
  {danger:3,type:'mixed',scenario:'squad'},
  {danger:3,type:'mixed',scenario:'invasion'},
  {danger:5,type:'siege',scenario:'siege'},
  {danger:4,type:'mixed',scenario:'column'},
  {danger:4,type:'mixed',scenario:'onslaught'},
  {danger:5,type:'mixed',scenario:'armada'},
  {danger:'diamond',type:'elites',scenario:'champions'}
];
