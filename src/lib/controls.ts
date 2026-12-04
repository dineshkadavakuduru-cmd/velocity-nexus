import { DEFAULT_CONTROLS } from "@/lib/constants";
import { resetTouchInput, touchInput } from "@/lib/touch";

const { forward, backward, left, right, handbrake, nitro } = DEFAULT_CONTROLS;
const drivingKeys = new Set([forward, backward, left, right, handbrake, nitro, "ShiftRight"]);
const heldKeys = new Set<string>();
let waitForNeutralGamepad = false;
let assistedInput: { throttle:number; steering:number; brake:boolean } | null = null;

export function updateAssistedInput(input: typeof assistedInput) {
  if(process.env.NODE_ENV==="development") assistedInput=input;
}

export function clearDrivingInput() {
  heldKeys.clear();
  assistedInput=null;
  resetTouchInput();
  waitForNeutralGamepad = true;
}

export function initControls(isPaused: () => boolean) {
  function onKeyDown(event: KeyboardEvent) {
    if (!drivingKeys.has(event.code) || isPaused() || event.defaultPrevented) return;
    if (event.target instanceof HTMLElement) {
      if (event.target.closest("input, select, textarea, [contenteditable]:not([contenteditable=false])")) return;
      if (event.code === "Space" && event.target.closest("button, [role=button]")) return;
    }

    event.preventDefault();
    // The OS may keep repeating a key that was held across a pause or blur.
    if (!event.repeat) heldKeys.add(event.code);
  }

  function onKeyUp(event: KeyboardEvent) {
    heldKeys.delete(event.code);
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearDrivingInput);
  document.addEventListener("visibilitychange", clearDrivingInput);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", clearDrivingInput);
    document.removeEventListener("visibilitychange", clearDrivingInput);
    clearDrivingInput();
  };
}

export function getInputState() {
  if(assistedInput) return {...assistedInput,handbrake:false,nitro:false};
  const gamepad = navigator.getGamepads?.()[0];
  const axisX = gamepad?.axes[0] ?? 0;
  const axisY = gamepad?.axes[1] ?? 0;
  const gamepadHandbrake = gamepad?.buttons[0]?.pressed ?? false;
  const gamepadNitro = gamepad?.buttons[1]?.pressed ?? false;
  const axisSteering = Math.abs(axisX) > 0.1 ? axisX : 0;

  if (!axisSteering && Math.abs(axisY) <= 0.1 && !gamepadHandbrake && !gamepadNitro) {
    waitForNeutralGamepad = false;
  }

  const keyboardSteering = Number(heldKeys.has(left) || touchInput.left) -
    Number(heldKeys.has(right) || touchInput.right);
  const useGamepad = !waitForNeutralGamepad;
  const handbrakePressed = heldKeys.has(handbrake) || touchInput.handbrake || (useGamepad && gamepadHandbrake);

  return {
    throttle: Number(heldKeys.has(forward) || touchInput.forward || (useGamepad && axisY < -0.1)),
    steering: keyboardSteering || (useGamepad ? axisSteering : 0),
    brake: heldKeys.has(backward) || touchInput.backward || handbrakePressed || (useGamepad && axisY > 0.1),
    handbrake: handbrakePressed,
    nitro: heldKeys.has(nitro) || heldKeys.has("ShiftRight") || touchInput.nitro || (useGamepad && gamepadNitro),
  };
}
