export type InputCommand='repair'|'interact'|'purchase'|'alternate'|'pause'|'confirm'|'primaryRelease'|
  'selectPrimary'|'selectMaintenance'|'selectCleanup'|'selectThrowable'|'selectConsumable';
export type LookDelta={x:number;y:number};

export abstract class GameInput {
  abstract get moveX():number;
  abstract get moveZ():number;
  abstract get primaryAction():boolean;
  abstract consumePrimaryPresses():number;
  abstract setEnabled(enabled:boolean):void;
  abstract consumeLook():LookDelta;
  abstract consume(command:InputCommand):boolean;
  abstract reset():void;
  abstract dispose():void;
}
