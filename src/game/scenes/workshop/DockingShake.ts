import type { FreeCamera } from '@babylonjs/core';
import { renderingConfig } from './renderingConfig';

const { approach, contact, shuttleScale } = renderingConfig.dockingShake;
const radians = 2 * Math.PI;

/** Shared hull vibration. Progress is zero outside alignment and one on contact. */
export class DockingShake {
  private impactTime = -Infinity;
  private impactScale = 0;
  private lift = 0;
  private pitch = 0;

  update(time: number, ship: number, shuttle: number): void {
    if (ship === 1 || shuttle === 1) {
      this.impactTime = time;
      this.impactScale = ship === 1 ? 1 : shuttleScale;
    }

    const progress = Math.max(ship < 1 ? ship : 0, (shuttle < 1 ? shuttle : 0) * shuttleScale);
    const age = time - this.impactTime;
    this.lift = this.pitch = 0;
    if (progress > 0) {
      const phase = radians * approach.frequencyHz * time;
      this.lift = approach.liftMeters * progress * Math.sin(phase);
      this.pitch = approach.pitchRadians * progress * Math.sin(phase * .73);
    }
    if (age < contact.durationSeconds) {
      const decay = this.impactScale * (1 - age / contact.durationSeconds) ** 2;
      const phase = radians * contact.frequencyHz * age;
      this.lift -= contact.liftMeters * decay * Math.cos(phase);
      this.pitch += contact.pitchRadians * decay * Math.cos(phase * .85);
    }
  }

  render(camera: FreeCamera): void {
    const scene = camera.getScene();
    if (!this.lift && !this.pitch) return scene.render();

    // Keep physics, weapon rays and the next input frame in the unshaken pose.
    const y = camera.position.y;
    const pitch = camera.rotation.x;
    try {
      camera.position.y += this.lift;
      camera.rotation.x += this.pitch;
      scene.render();
    } finally {
      camera.position.y = y;
      camera.rotation.x = pitch;
      camera.getViewMatrix(true);
    }
  }
}
