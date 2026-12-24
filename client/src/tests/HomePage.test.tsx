import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const capturedProps = vi.fn();

vi.mock("@designcodeio/threeui/components/KageLandingPage", () => ({
  KageLandingPage: (props: Record<string, unknown>) => {
    capturedProps(props);
    return <div data-testid="kage-landing-mock">SeatVision KageLandingPage</div>;
  },
}));

import { HomePage } from "../pages/HomePage";

describe("HomePage (ThreeUI KageLandingPage integration)", () => {
  it("passes the exact required typography and color props to KageLandingPage", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("kage-landing-mock")).toBeInTheDocument();
    expect(capturedProps).toHaveBeenCalledWith(
      expect.objectContaining({
        headingFont: "onest",
        bodyFont: "onest",
        headingWeight: "400",
        bodyWeight: "300",
        primaryColor: "#e0231c",
        headingSize: 46,
        bodySize: 17,
        headingLetterSpacing: -0.012,
      }),
    );
  });
});
