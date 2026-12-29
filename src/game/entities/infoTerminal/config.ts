export const terminalConfig={
  heightMeters:1.62, reachMeters:2.65, aimRadiusMeters:.48,
  // Right of the door when viewed from inside. Inset is measured from the room boundary.
  mounts:{
    core:        {offsetMeters:3.34,insetMeters:.12, scale:1},
    ammoStorage: {offsetMeters:3.25,insetMeters:.14, scale:1},
    greenhouse:  {offsetMeters:3.15,insetMeters:.20, scale:1},
    canteen:     {offsetMeters:3.55,insetMeters:.686,scale:1},
    arcade:      {offsetMeters:3.34,insetMeters:.675,scale:.82},
    cryoStorage: {offsetMeters:3.12,insetMeters:.61, scale:.54}
  },
  faceMeters:.15
} as const;
