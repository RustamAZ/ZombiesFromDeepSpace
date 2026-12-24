import { languages } from '../../data/settings/LanguageSettings';
import { inputConfig } from '../../systems/input/config';
import { modal,percentControl } from './GameControls';

export function gameDialogs(touch:boolean,values:{sound:number;music:number;sensitivity:number},demo=false){
  const settings=modal('settings','ut-settings',`
    <label class="ut-setting"><span data-text="graphics"></span><input type="checkbox" role="switch" class="gc-toggle"></label>
    <label class="ut-setting"><span data-text="language"></span><select>${languages.map(l=>`<option lang="${l.code}" value="${l.code}">${l.name}</option>`).join('')}</select></label>
    <label class="ut-setting"><span data-text="hudStyle"></span><select data-hud-style>
      <option value="classic" data-text="classicHud"></option><option value="ship" data-text="shipHud"></option>
    </select></label>
    <footer>
      ${demo?'':'<button class="gc-button" data-unstuck data-text="unstuck" data-title="unstuckHint"></button>'}
      <button class="gc-button" data-menu data-text="menu"></button><button class="gc-button primary" data-continue data-text="resume"></button>
    </footer>`);
  const range=inputConfig.lookSensitivity.ranges[touch?'mobile':'desktop'];
  settings.querySelector('.gc-body')!.prepend(
    percentControl('soundVolume',values.sound,0,100,1),
    percentControl('musicVolume',values.music,0,100,1),
    percentControl(touch?'touch':'mouse',values.sensitivity,range.min,range.max,range.step));
  const exit=modal('exitTitle','ut-exit',`
    <p data-text="${demo?'reset':'leaveRun'}"></p>
    <footer><button class="gc-button" data-cancel data-text="cancel"></button><button class="gc-button primary" data-exit data-text="exit"></button></footer>`);
  return {settings,exit};
}
