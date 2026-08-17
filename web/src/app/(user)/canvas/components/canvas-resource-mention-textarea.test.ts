import { describe, expect, it } from "vitest";

import { canvasResourceMentionAt } from "./canvas-resource-mention-textarea";

describe("canvas resource mention textarea", () => {
    it("recognizes mentions at the beginning and after Chinese text", () => {
        expect(canvasResourceMentionAt("@图片", 3)).toEqual({ start: 0, query: "图片" });
        expect(canvasResourceMentionAt("让人物参考@图片", 8)).toEqual({ start: 5, query: "图片" });
    });

    it("recognizes the mention at the cursor when editing in the middle", () => {
        const value = "让人物参考@图片保持背景不变";
        expect(canvasResourceMentionAt(value, 8)).toEqual({ start: 5, query: "图片" });
    });

    it("stops at whitespace or an earlier mention", () => {
        expect(canvasResourceMentionAt("参考@图片 继续", 8)).toBeNull();
        expect(canvasResourceMentionAt("参考@图片@视频", 8)).toEqual({ start: 5, query: "视频" });
    });
});
