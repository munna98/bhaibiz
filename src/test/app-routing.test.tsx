import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("verifies REPORT_NAV_ITEMS has valid icons and labels for all reports including register", async () => {
    const { REPORT_NAV_ITEMS } = await import("@/routes/_authenticated/app");
    expect(REPORT_NAV_ITEMS.length).toBe(7);
    for (const item of REPORT_NAV_ITEMS) {
      expect(item.icon).toBeDefined();
      expect(typeof item.icon).toBe("object"); // Lucide icon component is a forwardRef / object
      expect(item.label).toBeTruthy();
      expect(item.kind).toBeTruthy();
    }
  });
});
