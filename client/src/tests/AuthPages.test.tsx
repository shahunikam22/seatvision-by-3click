import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { CityProvider } from "../context/CityContext";
import { ReducedMotionProvider } from "../context/ReducedMotionContext";
import { AdminLoginPage } from "../pages/auth/AdminLoginPage";
import { CustomerLoginPage } from "../pages/auth/CustomerLoginPage";
import { OwnerLoginPage } from "../pages/auth/OwnerLoginPage";

// Stub /auth/me lookup during render
vi.stubGlobal(
  "fetch",
  vi.fn(() =>
    Promise.resolve({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ error: "UNAUTHORIZED" }),
    }),
  ),
);

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <ReducedMotionProvider>
        <CityProvider>
          <AuthProvider>{ui}</AuthProvider>
        </CityProvider>
      </ReducedMotionProvider>
    </MemoryRouter>,
  );
}

describe("Role-separated login pages branding & validation", () => {
  it("renders SeatVision by 3click branding on customer login and validates empty submit", async () => {
    const user = userEvent.setup();
    renderWithProviders(<CustomerLoginPage />);

    expect(screen.getAllByText(/SeatVision by 3click/i).length).toBeGreaterThanOrEqual(2);
    await user.click(screen.getByRole("button", { name: /Sign in as Customer/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter both your email and password/i);
  });

  it("renders separate theatre owner login portal with SeatVision by 3click branding", () => {
    renderWithProviders(<OwnerLoginPage />);
    expect(screen.getByRole("heading", { name: /Theatre Owner Sign In/i })).toBeInTheDocument();
    expect(screen.getAllByText(/SeatVision by 3click/i).length).toBeGreaterThanOrEqual(2);
  });

  it("renders separate admin login portal with SeatVision by 3click branding", () => {
    renderWithProviders(<AdminLoginPage />);
    expect(screen.getByRole("heading", { name: /Admin Sign In/i })).toBeInTheDocument();
    expect(screen.getAllByText(/SeatVision by 3click/i).length).toBeGreaterThanOrEqual(2);
  });
});
