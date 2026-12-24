import "@designcodeio/threeui/style.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { CityProvider } from "./context/CityContext";
import { ReducedMotionProvider } from "./context/ReducedMotionContext";
import "./styles/theme.css";
import "./styles/a11y.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ReducedMotionProvider>
        <CityProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </CityProvider>
      </ReducedMotionProvider>
    </BrowserRouter>
  </StrictMode>,
);
