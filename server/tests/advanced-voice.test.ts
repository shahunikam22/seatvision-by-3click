import { describe, expect, it } from "vitest";
import { parseVoiceBookingIntent } from "../src/modules/advanced/advanced.routes.js";

describe("Advanced Suite: multilingual voice intent parser (EN / HI / MR)", () => {
  it("parses English wheelchair and seat count intent", () => {
    const res = parseVoiceBookingIntent("Book 3 center wheelchair seats in Pune", "en");
    expect(res.partySize).toBe(3);
    expect(res.zone).toBe("CENTER");
    expect(res.city).toBe("Pune");
    expect(res.requireWheelchair).toBe(true);
  });

  it("parses Hindi voice booking transcript", () => {
    const res = parseVoiceBookingIntent("मुंबई में दो पीछे की सीट चाहिए", "hi");
    expect(res.partySize).toBe(2);
    expect(res.zone).toBe("BACK");
    expect(res.city).toBe("Mumbai");
    expect(res.reply).toContain("मुंबई");
  });

  it("parses Marathi voice booking transcript", () => {
    const res = parseVoiceBookingIntent("पुणे मध्ये चार मधल्या सीट्स व्हीलचेअर सुविधेसह", "mr");
    expect(res.partySize).toBe(4);
    expect(res.zone).toBe("CENTER");
    expect(res.city).toBe("Pune");
    expect(res.requireWheelchair).toBe(true);
  });
});
