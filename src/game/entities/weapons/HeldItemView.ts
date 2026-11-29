export interface HeldItemView {
  setVisible(visible: boolean): void;
  update(deltaSeconds: number, aspectRatio: number): void;
  dispose(): void;
}
