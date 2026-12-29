import './styles.css';
import { SceneController } from './game/scenes/SceneController';
import { YandexPlatform } from './game/platform/yandex/YandexPlatform';

if(import.meta.env.DEV && new URLSearchParams(location.search).has('a1')){
  void import('./game/dev/balance/stand').then(({openStand})=>openStand());
}else{
  const menu = document.querySelector<HTMLElement>('#main-menu')!;
  menu.inert = true;
  document.querySelector('#menu-status')!.textContent = '…';
  let scenes: SceneController | undefined;
  let disposed = false;
  import.meta.hot?.dispose(() => { disposed = true; scenes?.dispose(); });
  void YandexPlatform.init().then(platform => {
    if (disposed) return platform.dispose();
    scenes = new SceneController(platform);
    menu.inert = false;
    platform.ready();
  });
}
