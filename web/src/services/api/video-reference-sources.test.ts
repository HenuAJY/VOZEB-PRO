import { describe, expect, it, vi } from "vitest";

import { resolveCompatibleImageSources, resolveGlobalAiOpcImageSources, resolvePublicImageSources } from "./video-payloads";

describe("视频参考图公网 URL", () => {
    it("直接复用长期 OSS URL，不读取媒体内容", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch");
        const remoteUrl = "https://cdn.example.com/reference.png";
        const image = { id: "image-1", name: "reference.png", type: "image/png", dataUrl: "data:image/png;base64,eA==", remoteUrl };

        await expect(resolveCompatibleImageSources(image)).resolves.toEqual([remoteUrl]);
        await expect(resolvePublicImageSources(image)).resolves.toEqual([remoteUrl]);
        await expect(resolveGlobalAiOpcImageSources(image)).resolves.toEqual([remoteUrl]);
        expect(fetchMock).not.toHaveBeenCalled();
        fetchMock.mockRestore();
    });
});
