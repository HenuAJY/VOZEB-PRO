import { describe, expect, it, vi } from "vitest";

import { hydrateNodeGenerationContext } from "./canvas-node-generation";

describe("hydrateNodeGenerationContext", () => {
    it("保留 Canvas 参考图的长期公网 URL，不通过媒体代理读取", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch");
        const remoteUrl = "https://cdn.example.com/reference.png";

        const result = await hydrateNodeGenerationContext({
            prompt: "参考生图",
            referenceImages: [{ id: "image-1", name: "reference.png", type: "image/png", dataUrl: remoteUrl, url: remoteUrl, remoteUrl }],
            referenceVideos: [],
            referenceAudios: [],
            textCount: 0,
            imageCount: 1,
            videoCount: 0,
            audioCount: 0,
        });

        expect(result.referenceImages[0]).toMatchObject({ dataUrl: remoteUrl, url: remoteUrl, remoteUrl });
        expect(fetchMock).not.toHaveBeenCalled();
        fetchMock.mockRestore();
    });
});
