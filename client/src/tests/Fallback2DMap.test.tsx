import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Fallback2DMap } from "../components/three/Fallback2DMap";
import type { ShowSeat } from "../components/three/types";
import { ViewScoreHUD } from "../components/three/ViewScoreHUD";

const sampleSeats: ShowSeat[] = [
  {
    id: 1,
    rowLabel: "A",
    seatNumber: 1,
    seatCode: "A1",
    category: "STANDARD",
    status: "AVAILABLE",
    effectivePricePaise: 22000,
    posX: -1,
    posY: 0,
    posZ: 5,
    rotY: 0.1,
    isWheelchair: true,
    isCompanion: false,
    isAisle: true,
    isLowClimb: true,
    viewScore: 7.4,
    sightlineScore: 7.2,
    acousticScore: 7.0,
    distanceScore: 7.8,
  },
  {
    id: 2,
    rowLabel: "A",
    seatNumber: 2,
    seatCode: "A2",
    category: "STANDARD",
    status: "AVAILABLE",
    effectivePricePaise: 22000,
    posX: 0,
    posY: 0,
    posZ: 5,
    rotY: 0,
    isWheelchair: false,
    isCompanion: true,
    isAisle: false,
    isLowClimb: true,
    viewScore: 8.6,
    sightlineScore: 8.5,
    acousticScore: 8.3,
    distanceScore: 8.9,
  },
];

describe("Fallback2DMap keyboard access & ViewScoreHUD", () => {
  it("supports arrow-key navigation and Enter selection on 2D seat map", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onFocus = vi.fn();

    render(
      <Fallback2DMap
        seats={sampleSeats}
        selectedSeatIds={[]}
        recommendedSeatIds={[2]}
        filter={{ wheelchair: false, companion: false, aisle: false, lowClimb: false }}
        onToggleSeat={onToggle}
        onFocusSeat={onFocus}
      />,
    );

    const seatA1 = screen.getByRole("button", { name: /Seat A1/i });
    const seatA2 = screen.getByRole("button", { name: /Seat A2/i });

    seatA1.focus();
    await user.keyboard("{ArrowRight}");
    expect(seatA2).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ seatCode: "A2" }));
  });

  it("displays View Score out of 10 breakdown and accessibility badges in ViewScoreHUD", () => {
    render(<ViewScoreHUD seat={sampleSeats[0]} />);
    expect(screen.getByText(/Seat A1/i)).toBeInTheDocument();
    expect(screen.getByText("7.4")).toBeInTheDocument();
    expect(screen.getByText(/Wheelchair Bay/i)).toBeInTheDocument();
    expect(screen.getByText(/Low-Climb/i)).toBeInTheDocument();
  });
});
