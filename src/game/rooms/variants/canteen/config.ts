export const canteenConfig={
  kind:'canteen', model:'canteen.glb?v=4da06b4d',
  width:19.2, length:22.8, height:5.5, exitHeight:0, turretLimit:4,
  counter:{width:14.6,depth:2,height:.52},
  reachMeters:3.1, stationAimRadiusMeters:1.05, stationAimHeightMeters:.2,
  kiosk:{
    fillings:['Patty','Cheese','Tomato','Lettuce','Sauce'],
    display:{widthMeters:.93,heightMeters:.29,outsetMeters:.51,dropMeters:.77},
    coinsPerLayer:1, penaltyCoins:1, aimRadiusMeters:1.04,
    widthMeters:3.17, heightMeters:1.05, depthMeters:1.355,
    launchSeconds:1.55, shutterSeconds:.8, receiptSeconds:3.5,
    flightMeters:13, liftMeters:.2, maxStackMeters:1.02, plateSurfaceMeters:.049
  },
  cola:{price:15,waves:3,bonusPercent:30,aimRadiusMeters:.58,dispenseSeconds:20/24,travelMeters:.072},
  burger:{displayName:'Бургер',maxFillings:10,maxHealingFillings:5,healPercent:10,dropSeconds:.4,flipSeconds:.36}
} as const;

export const ingredientNames={
  Crown:'Взять булочку', Patty:'Котлета', Cheese:'Сыр', Lettuce:'Салат',
  Tomato:'Помидор', Sauce:'Соус', Heel:'Завершить бургер'
} as const;
export type Ingredient=keyof typeof ingredientNames;
export const ingredients=Object.keys(ingredientNames) as Ingredient[];
