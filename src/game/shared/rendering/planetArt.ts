import type { PlanetType } from '../../systems/galaxy/config';

export function planetArtUrl(type: PlanetType): string {
  return `${import.meta.env.BASE_URL}assets/images/planets/${type}.webp`;
}
