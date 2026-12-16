import "./lib/validation";
import { ThemeProvider } from "./context/Theme";
import { StrictMode } from "react";

import { createRoot } from "react-dom/client";

import { BrowserRouter } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";

import { VaultProvider } from "./context/VaultContext";

import App from "./App";

import "./index.css";

createRoot(
  document.getElementById("root")!
).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <VaultProvider>
            <App />
          </VaultProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);