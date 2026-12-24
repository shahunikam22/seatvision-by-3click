import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { OriginalPoster } from "../components/movies/OriginalPoster";
import { AuthProvider } from "../context/AuthContext";
import { CityProvider } from "../context/CityContext";
import { ReducedMotionProvider } from "../context/ReducedMotionContext";
import { AdminDashboardPage } from "../pages/admin/AdminDashboardPage";
import { OwnerDashboardPage } from "../pages/owner/OwnerDashboardPage";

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

function wrap(ui: React.ReactElement) {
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

describe("Module 4 UI: original posters & protected portals", () => {
  it("renders accessible original SVG movie poster with SeatVision · 3click stamp", () => {
    render(
      <OriginalPoster
        title="Monsoon Cipher"
        language="Hindi"
        genre="Sci-Fi Thriller"
        certification="UA"
      />,
    );
    expect(screen.getByRole("img", { name: /Monsoon Cipher original poster/i })).toBeInTheDocument();
    expect(screen.getByText(/SEATVISION · 3CLICK/i)).toBeInTheDocument();
  });

  it("gates Owner console when signed out", () => {
    wrap(<OwnerDashboardPage />);
    expect(screen.getByRole("heading", { name: /Theatre Owner Access Required/i })).toBeInTheDocument();
  });

  it("gates Admin console when signed out", () => {
    wrap(<AdminDashboardPage />);
    expect(screen.getByRole("heading", { name: /Platform Admin Access Required/i })).toBeInTheDocument();
  });
});
