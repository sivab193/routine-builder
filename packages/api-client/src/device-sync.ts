let pause: (() => Promise<void>) | undefined;
export function registerDeviceSync(controller: () => Promise<void>) {
  pause = controller;
  return () => {
    if (pause === controller) pause = undefined;
  };
}
/** Stop uploads before replacing a device workspace; cloud records stay intact. */
export async function pauseDeviceSync() {
  await pause?.();
}
