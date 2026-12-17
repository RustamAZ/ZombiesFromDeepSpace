/** Use raw mouse movement on initial entry and when resuming from pause. */
export async function requestMouseLock(canvas:HTMLCanvasElement):Promise<void> {
  try {
    await canvas.requestPointerLock({unadjustedMovement:true});
  } catch (error) {
    // Retry only when the browser cannot provide raw input.
    if (!(error instanceof TypeError) && !(error instanceof DOMException && error.name==='NotSupportedError')) throw error;
    await canvas.requestPointerLock();
  }
}
