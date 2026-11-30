import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCreateSignedUrls = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: {
      from: vi.fn(() => ({
        createSignedUrls: mockCreateSignedUrls,
      })),
    },
  },
}));

import {
  getCachedPhotoUrl,
  getCachedPhotoUrls,
  invalidatePhotoCache,
  photosQuery,
  signedPhotoUrls,
} from "@/lib/workers";

describe("worker photo caching", () => {
  beforeEach(() => {
    invalidatePhotoCache();
    mockCreateSignedUrls.mockReset();
  });

  it("returns empty record without calling storage when paths is empty", async () => {
    const res = await signedPhotoUrls([]);
    expect(res).toEqual({});
    expect(mockCreateSignedUrls).not.toHaveBeenCalled();
  });

  it("fetches signed urls and caches them", async () => {
    mockCreateSignedUrls.mockResolvedValueOnce({
      data: [
        { path: "c1/w1/photo/1.jpg", signedUrl: "https://example.com/w1.jpg?token=abc" },
        { path: "c1/w2/photo/2.jpg", signedUrl: "https://example.com/w2.jpg?token=def" },
      ],
    });

    const res1 = await signedPhotoUrls(["c1/w1/photo/1.jpg", "c1/w2/photo/2.jpg"]);
    expect(res1).toEqual({
      "c1/w1/photo/1.jpg": "https://example.com/w1.jpg?token=abc",
      "c1/w2/photo/2.jpg": "https://example.com/w2.jpg?token=def",
    });
    expect(mockCreateSignedUrls).toHaveBeenCalledTimes(1);

    // Second call with same paths should use cache and not hit storage again
    const res2 = await signedPhotoUrls(["c1/w1/photo/1.jpg", "c1/w2/photo/2.jpg"]);
    expect(res2).toEqual(res1);
    expect(mockCreateSignedUrls).toHaveBeenCalledTimes(1);
  });

  it("fetches only uncached paths on partial cache hit", async () => {
    mockCreateSignedUrls.mockResolvedValueOnce({
      data: [{ path: "c1/w1/photo/1.jpg", signedUrl: "https://example.com/w1.jpg?token=abc" }],
    });
    await signedPhotoUrls(["c1/w1/photo/1.jpg"]);
    expect(mockCreateSignedUrls).toHaveBeenCalledWith(["c1/w1/photo/1.jpg"], 3600);

    mockCreateSignedUrls.mockResolvedValueOnce({
      data: [{ path: "c1/w2/photo/2.jpg", signedUrl: "https://example.com/w2.jpg?token=def" }],
    });
    const res = await signedPhotoUrls(["c1/w1/photo/1.jpg", "c1/w2/photo/2.jpg"]);
    expect(res).toEqual({
      "c1/w1/photo/1.jpg": "https://example.com/w1.jpg?token=abc",
      "c1/w2/photo/2.jpg": "https://example.com/w2.jpg?token=def",
    });
    // Only w2 should have been requested on second call
    expect(mockCreateSignedUrls).toHaveBeenCalledWith(["c1/w2/photo/2.jpg"], 3600);
  });

  it("reads from synchronous getCachedPhotoUrl and getCachedPhotoUrls", async () => {
    mockCreateSignedUrls.mockResolvedValueOnce({
      data: [{ path: "c1/w1/photo/1.jpg", signedUrl: "https://example.com/w1.jpg?token=abc" }],
    });
    await signedPhotoUrls(["c1/w1/photo/1.jpg"]);

    expect(getCachedPhotoUrl("c1/w1/photo/1.jpg")).toBe("https://example.com/w1.jpg?token=abc");
    expect(getCachedPhotoUrl("c1/w99/photo/99.jpg")).toBeUndefined();

    expect(getCachedPhotoUrls(["c1/w1/photo/1.jpg", "c1/w99/photo/99.jpg"])).toEqual({
      "c1/w1/photo/1.jpg": "https://example.com/w1.jpg?token=abc",
    });
  });

  it("invalidates cache properly for single path or all paths", async () => {
    mockCreateSignedUrls.mockResolvedValueOnce({
      data: [
        { path: "c1/w1/photo/1.jpg", signedUrl: "https://example.com/w1.jpg?token=abc" },
        { path: "c1/w2/photo/2.jpg", signedUrl: "https://example.com/w2.jpg?token=def" },
      ],
    });
    await signedPhotoUrls(["c1/w1/photo/1.jpg", "c1/w2/photo/2.jpg"]);

    invalidatePhotoCache("c1/w1/photo/1.jpg");
    expect(getCachedPhotoUrl("c1/w1/photo/1.jpg")).toBeUndefined();
    expect(getCachedPhotoUrl("c1/w2/photo/2.jpg")).toBe("https://example.com/w2.jpg?token=def");

    invalidatePhotoCache();
    expect(getCachedPhotoUrl("c1/w2/photo/2.jpg")).toBeUndefined();
  });

  it("photosQuery produces deterministic query keys regardless of path order", () => {
    const q1 = photosQuery("comp-1", ["b.jpg", "a.jpg"]);
    const q2 = photosQuery("comp-1", ["a.jpg", "b.jpg"]);
    expect(q1.queryKey).toEqual(q2.queryKey);
    expect(q1.queryKey).toEqual(["photo-urls", "comp-1", "a.jpg|b.jpg"]);
  });
});
