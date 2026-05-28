export function showToast(
  message: string,
  variant: "info" | "error" = "info",
  durationMs = 5000,
): void {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast${variant === "error" ? " toast-error" : ""}`;
  el.textContent = message;
  container.appendChild(el);
  window.setTimeout(() => {
    el.style.transition = "opacity 250ms ease-out";
    el.style.opacity = "0";
    window.setTimeout(() => el.remove(), 280);
  }, durationMs);
}
