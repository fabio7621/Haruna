// Gamepad API "standard" layout. Button positions are identical on Xbox
// and PlayStation controllers even when the browser hides the device name.
const buttons = {
  confirm: 0,
  back: 1,
  west: 2,
  north: 3,
  downshift: 4,
  upshift: 5,
  menu: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
};
const idle = { axis: 0, gas: 0, brake: 0, hand: false };

function family(id) {
  if (/playstation|dualshock|dualsense|054c|sony/i.test(id))
    return "PlayStation";
  if (/xbox|xinput|045e/i.test(id)) return "Xbox";
  return "Gamepad";
}
function analog(value, deadZone) {
  if (!Number.isFinite(value) || Math.abs(value) <= deadZone) return 0;
  return (
    (Math.sign(value) * (Math.min(1, Math.abs(value)) - deadZone)) /
    (1 - deadZone)
  );
}

export function createController(browser) {
  let index = null,
    id,
    held = {},
    confirming = false,
    unavailable = !browser.getGamepads;
  const pad = {
    name: "",
    status: "waiting",
    input: idle,
    pressed: {},
    disconnected: false,
    poll(deadZone, { testing = false, driving = true } = {}) {
      let devices = [];
      if (!unavailable) {
        try {
          devices = browser.getGamepads();
        } catch {
          // Embedded contexts can block the API. Keep keyboard/touch active.
          unavailable = true;
        }
      }
      const connected = (device) =>
        device?.connected && device.mapping === "standard";
      let device = index === null ? null : devices[index];
      if (!connected(device)) device = devices.find(connected);
      const changed = index !== (device?.index ?? null) || id !== device?.id;
      pad.disconnected = index !== null && changed;
      if (changed) {
        index = device?.index ?? null;
        id = device?.id;
        pad.name = device ? family(id) : "";
        held = {};
        confirming = false;
      }
      if (!device) {
        pad.status = unavailable
          ? "unavailable"
          : devices.some((d) => d?.connected)
            ? "unmapped"
            : "waiting";
        pad.input = idle;
        pad.pressed = {};
        return;
      }
      pad.status = "connected";
      const x = device.axes[0],
        y = device.axes[1];
      const down = (i) => !!device.buttons[i]?.pressed;
      const trigger = (i) =>
        analog(device.buttons[i]?.value ?? +down(i), 0.035);
      // A / Cross is also the handbrake. Let go after a menu confirmation
      // before enabling it, especially on the first frame after resume.
      confirming = down(0) && (confirming || !driving || changed);
      pad.input = {
        axis: +down(15) - +down(14) || analog(x, deadZone),
        gas: trigger(7),
        brake: trigger(6),
        hand: down(0) && !confirming,
      };
      // Latch menu directions so a held stick or bumper only fires once.
      const stick = { left: -x, right: x, up: -y, down: y };
      for (const key in buttons) {
        const active =
          down(buttons[key]) ||
          (!testing && stick[key] > (held[key] ? 0.32 : 0.62));
        pad.pressed[key] = active && !held[key] && !changed;
        held[key] = active;
      }
    },
  };
  return pad;
}
