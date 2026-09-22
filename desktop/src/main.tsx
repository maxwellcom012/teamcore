import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/app";
import { getRuntime } from "./runtime";
import "./styles.css";

const runtime = getRuntime();

window.addEventListener("error", (event) => {
  runtime.logger.error("Uncaught error", event.error ?? event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  runtime.logger.error("Unhandled promise rejection", event.reason);
});

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

createRoot(container).render(
  <React.StrictMode>
    <App runtime={runtime} />
  </React.StrictMode>,
);
