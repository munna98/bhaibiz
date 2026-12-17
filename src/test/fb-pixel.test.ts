import { describe, it, expect, vi, afterEach } from "vitest";
import {
  FB_PIXEL_ID,
  FB_PIXEL_INIT_SCRIPT,
  trackPixelEvent,
  trackPixelPageView,
} from "@/lib/fb-pixel";

describe("Facebook Pixel helper", () => {
  afterEach(() => {
    delete window.fbq;
  });

  it("configures the expected pixel ID in the base script", () => {
    expect(FB_PIXEL_ID).toBe("1638431300901879");
    expect(FB_PIXEL_INIT_SCRIPT).toContain(`fbq('init', '${FB_PIXEL_ID}')`);
    expect(FB_PIXEL_INIT_SCRIPT).toContain("fbq('track', 'PageView')");
  });

  it("calls window.fbq when available", () => {
    const fbqSpy = vi.fn();
    window.fbq = fbqSpy;

    trackPixelPageView();
    expect(fbqSpy).toHaveBeenCalledWith("track", "PageView");

    trackPixelEvent("CompleteRegistration");
    expect(fbqSpy).toHaveBeenCalledWith("track", "CompleteRegistration");

    trackPixelEvent("StartTrial", { content_name: "company_onboarding" });
    expect(fbqSpy).toHaveBeenCalledWith("track", "StartTrial", {
      content_name: "company_onboarding",
    });
  });

  it("is a no-op when window.fbq is not defined", () => {
    delete window.fbq;
    expect(() => trackPixelPageView()).not.toThrow();
    expect(() => trackPixelEvent("CompleteRegistration")).not.toThrow();
  });
});
