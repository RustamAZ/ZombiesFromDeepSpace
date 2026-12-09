import type { Language } from '../settings/LanguageSettings';

export type SignId = 'airlock' | 'turretShop' | 'ammoShop';

export const signTexts = {
  ru: {
    airlock: { title: 'ШЛЮЗ', subtitle: 'ВЫБРОСА МУСОРА' },
    turretShop: { title: 'МАГАЗИН', subtitle: 'ТУРЕЛЕЙ' },
    ammoShop: { title: 'МАГАЗИН', subtitle: 'АМУНИЦИИ' }
  },
  en: {
    airlock: { title: 'AIRLOCK', subtitle: 'WASTE DISPOSAL' },
    turretShop: { title: 'TURRET', subtitle: 'SHOP' },
    ammoShop: { title: 'AMMO', subtitle: 'SHOP' }
  }
} satisfies Record<Language, Record<SignId, { title: string; subtitle: string }>>;
