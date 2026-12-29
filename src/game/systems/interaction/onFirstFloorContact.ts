import type { PhysicsBody, Vector3 } from '@babylonjs/core';
import { boxDropConfig } from './config';

export function onFirstFloorContact(body: PhysicsBody, landed: (point: Vector3) => void): void {
  const collisions = body.getCollisionObservable();
  const observer = collisions.add(({ normal, point }) => {
    // Havok reports the contact normal pointing out of the item, down toward its support.
    if (!normal || !point || normal.y > -boxDropConfig.minSupportNormalY) return;
    collisions.remove(observer);
    body.setCollisionCallbackEnabled(false);
    landed(point.clone());
  });
  body.setCollisionCallbackEnabled(true);
}
