import type { Campaign } from '../../systems/run/Campaign';
import type { Destination } from '../../systems/galaxy/GalaxyTravel';
import type { RoomKind } from '../../systems/contracts/config';

export interface CampaignActions {
  readonly tutorialDestination?:Destination;
  campaign:Campaign;
  readonly transferCount:number;
  readonly shipLayout:readonly {installed:number;capacity:number}[];
  reorder(order:readonly RoomKind[]):void;
  fly(to:Destination,abandonConfirmed?:boolean):void;
  evacuate():void;
  restart():void;
}
