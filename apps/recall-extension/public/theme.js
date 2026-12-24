// Before first paint, so the panel never flashes the wrong colours. The person's choice, or else the device's.
{
  let chosen = null;
  try {
    chosen = localStorage.getItem("recall-theme");
  } catch {
    // Storage refused: follow the device.
  }
  document.documentElement.dataset.theme =
    chosen === "dark" || chosen === "light"
      ? chosen
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
}
