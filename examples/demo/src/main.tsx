import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// Base styles first: each component's own styles load after and build on them.
import "./styles.css";

import { App } from "./App";

const rootElement = document.querySelector("#root");
if (!rootElement) {
  throw new Error("Root element not found.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
