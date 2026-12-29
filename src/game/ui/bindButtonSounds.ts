export function bindButtonSounds(root: Document, play: () => void, signal: AbortSignal): void {
  const activate = (event: MouseEvent) => {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const button = event.target.closest('button, [role="button"], input[type="checkbox"]');
    if (!button || button.matches(':disabled') || button.closest('[aria-disabled="true"], [inert]')) return;

    // The HUD accepts a second finger while a joystick is held, even without a click.
    const onPress = button.matches('.ut-context button, .ut-inventory button');
    if (event.type === 'pointerdown') {
      if (onPress) play();
    } else if (!onPress || event.detail === 0) {
      play();
    }
  };
  const options = { capture: true, signal };
  root.addEventListener('pointerdown', activate, options);
  root.addEventListener('click', activate, options);
}
