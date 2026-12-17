export const zombieVisualModes = ['procedural','imported-static','imported-animated'] as const;

export type ZombieVisualMode = typeof zombieVisualModes[number];

export const zombieVisualModeLabels:Record<ZombieVisualMode,string> = {
  procedural:'Процедурная',
  'imported-static':'GLB без анимации',
  'imported-animated':'GLB + Run/Attack/Death'
};
