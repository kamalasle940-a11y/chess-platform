export function toast(message: string, kind: "success" | "info" | "error" = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("chesssynth-toast", { detail: { message, kind, id: Date.now() + Math.random() } }));
}
