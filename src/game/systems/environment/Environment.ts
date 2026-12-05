export abstract class Environment {
  abstract update(dt: number): void;
  abstract dispose(): void;
}
