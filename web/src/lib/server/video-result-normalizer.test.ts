import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    downloadMediaToFile: vi.fn(),
    writeReferenceMediaFile: vi.fn(),
    inspectReusableExternalMedia: vi.fn(),
    copyReusableExternalMedia: vi.fn(),
    createExternalMediaPublicUrl: vi.fn(),
}));

vi.mock("@/lib/server/media-download", () => ({ downloadMediaToFile: mocks.downloadMediaToFile }));
vi.mock("@/lib/server/reference-asset-store", () => ({ writeReferenceMediaFile: mocks.writeReferenceMediaFile }));
vi.mock("@/lib/server/object-storage-service", () => ({ copyReusableExternalMedia: mocks.copyReusableExternalMedia, createExternalMediaPublicUrl: mocks.createExternalMediaPublicUrl, inspectReusableExternalMedia: mocks.inspectReusableExternalMedia }));

import { normalizeVideoResult } from "./video-result-normalizer";

describe("normalizeVideoResult", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.downloadMediaToFile.mockResolvedValue({ bytes: 1024, mimeType: "video/mp4" });
        mocks.writeReferenceMediaFile.mockResolvedValue({ token: "permanent/2026/07/19/videos/result.mp4", mimeType: "video/mp4", bytes: 512 });
        mocks.inspectReusableExternalMedia.mockResolvedValue(null);
        mocks.copyReusableExternalMedia.mockResolvedValue({ storageProvider: "object", externalObjectKey: "vozeb-pro/media/reference/result.mp4" });
        mocks.createExternalMediaPublicUrl.mockResolvedValue(null);
    });

    it("stores the upstream result unchanged and records the duration sent to the provider", async () => {
        const result = await normalizeVideoResult({ url: "/api/ai/system/video/_media?url=result", origin: "http://localhost", cookie: "session=test", requestedDurationSeconds: 5, ownerUserId: "user" });

        expect(mocks.writeReferenceMediaFile.mock.calls[0][0]).toMatch(/source-video$/);
        expect(result).toEqual({ url: "/api/reference-assets/permanent/2026/07/19/videos/result.mp4", mimeType: "video/mp4", durationMs: 5000 });
    });

    it("copies a verified same-bucket result without downloading or uploading it through the app", async () => {
        mocks.inspectReusableExternalMedia.mockResolvedValue({ key: "new-api/result.mp4", bytes: 2048, mimeType: "video/mp4" });

        const result = await normalizeVideoResult({ url: "/api/ai/system/video/_media?url=result", reusableSourceUrl: "https://media.oss.example.com/new-api/result.mp4", origin: "http://localhost", ownerUserId: "user", projectId: "canvas-one" });

        expect(result.url).toMatch(/^\/api\/reference-assets\/permanent\/.+\.mp4$/);
        expect(mocks.copyReusableExternalMedia).toHaveBeenCalledWith(expect.objectContaining({ key: "new-api/result.mp4" }), expect.objectContaining({ ownerUserId: "user", projectId: "canvas-one" }));
        expect(mocks.downloadMediaToFile).not.toHaveBeenCalled();
        expect(mocks.writeReferenceMediaFile).not.toHaveBeenCalled();
    });

    it("returns the copied object's public URL while retaining its internal identity", async () => {
        mocks.inspectReusableExternalMedia.mockResolvedValue({ key: "new-api/result.mp4", bytes: 2048, mimeType: "video/mp4" });
        mocks.createExternalMediaPublicUrl.mockResolvedValue("https://cdn.example.com/vozeb-pro/result.mp4");

        const result = await normalizeVideoResult({ url: "https://upstream.example/result.mp4", origin: "http://localhost", ownerUserId: "user" });

        expect(result).toMatchObject({
            url: "https://cdn.example.com/vozeb-pro/result.mp4",
            remoteUrl: "https://cdn.example.com/vozeb-pro/result.mp4",
            serverUrl: expect.stringMatching(/^\/api\/reference-assets\/permanent\//),
            storageKey: expect.stringMatching(/^permanent\//),
        });
    });

    it("keeps the upstream media type without re-encoding", async () => {
        mocks.downloadMediaToFile.mockResolvedValue({ bytes: 1024, mimeType: "video/webm" });

        const result = await normalizeVideoResult({ url: "/api/source.mp4", origin: "http://localhost", requestedDurationSeconds: 5, ownerUserId: "user" });

        expect(mocks.writeReferenceMediaFile.mock.calls[0][0]).toMatch(/source-video$/);
        expect(mocks.writeReferenceMediaFile).toHaveBeenCalledWith(expect.any(String), "video", "video/webm", true, expect.objectContaining({ ownerUserId: "user", source: "video-task" }));
        expect(result.durationMs).toBe(5000);
    });

    it("omits duration metadata when the provider selects the duration", async () => {
        const result = await normalizeVideoResult({ url: "/api/source.mp4", origin: "http://localhost", ownerUserId: "user" });

        expect(result).not.toHaveProperty("durationMs");
        expect(mocks.writeReferenceMediaFile).toHaveBeenCalledOnce();
    });

    it("keeps long requested durations in stored metadata", async () => {
        const result = await normalizeVideoResult({ url: "/api/source.mp4", origin: "http://localhost", requestedDurationSeconds: 60, ownerUserId: "user" });

        expect(result.durationMs).toBe(60_000);
    });
});
