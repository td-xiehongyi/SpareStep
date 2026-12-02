import { createRoot } from "react-dom/client";
import SpareStep from "./SpareStep";
import "./riso.css";

createRoot(document.getElementById("root")!).render(<SpareStep />);

if (import.meta.env.PROD && !("__TAURI_INTERNALS__" in window) && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
