import type { Language } from '../settings/LanguageSettings';

export type SignId = 'airlock' | 'turretShop' | 'ammoShop' | 'passage' | 'cargo' | 'navigation';

export const signTexts = {
  ru: {
    navigation: { title: 'БОРТОВОЙ', subtitle: 'КОМПЬЮТЕР' },
    cargo: { title: 'ГРУЗОВОЙ ШЛЮЗ', subtitle: '' },
    passage: { title: 'ПРОХОД', subtitle: '' },
    airlock: { title: 'ШЛЮЗ', subtitle: 'ВЫБРОСА МУСОРА' },
    turretShop: { title: 'МАГАЗИН', subtitle: 'ТУРЕЛЕЙ' },
    ammoShop: { title: 'МАГАЗИН', subtitle: 'АМУНИЦИИ' }
  },
  en: {
    navigation: { title: 'ONBOARD', subtitle: 'COMPUTER' },
    cargo: { title: 'CARGO AIRLOCK', subtitle: '' },
    passage: { title: 'PASSAGE', subtitle: '' },
    airlock: { title: 'AIRLOCK', subtitle: 'WASTE DISPOSAL' },
    turretShop: { title: 'TURRET', subtitle: 'SHOP' },
    ammoShop: { title: 'AMMO', subtitle: 'SHOP' }
  }
} satisfies Record<Language, Record<SignId, { title: string; subtitle: string }>>;
