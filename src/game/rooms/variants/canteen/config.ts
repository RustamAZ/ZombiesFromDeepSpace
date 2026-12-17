export const canteenConfig={
  kind:'canteen', model:'canteen.glb?v=9e22e6eb',
  width:19.2, length:22.8, height:5.5, exitHeight:0, turretLimit:4,
  counter:{width:14.6,depth:2,height:.52},
  reachMeters:3.1,
  cola:{price:15,waves:3,bonusPercent:30,dispenseSeconds:20/24,travelMeters:.072},
  burger:{displayName:'Бургер',maxFillings:10,maxHealingFillings:5,healPercent:10,dropSeconds:.4,flipSeconds:.36}
} as const;

export const ingredientNames={
  Crown:'Взять булочку', Patty:'Котлета', Cheese:'Сыр', Lettuce:'Салат',
  Tomato:'Помидор', Sauce:'Соус', Heel:'Завершить бургер'
} as const;
export type Ingredient=keyof typeof ingredientNames;
export const ingredients=Object.keys(ingredientNames) as Ingredient[];
