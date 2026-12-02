export interface HeldItemView {
  setVisible(visible: boolean): void;
  setSwitchDepth(depth: number): void;
  update(deltaSeconds: number, aspectRatio: number): void;
  dispose(): void;
}
