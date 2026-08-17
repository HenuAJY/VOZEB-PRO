import { describe, expect, it } from "vitest";

import { GenerationSubmissionSafeFailure, GenerationSubmissionUncertainError, generationSubmissionResponseError } from "./generation-submission-error";

describe("generation submission errors", () => {
    it("marks explicit quota and rate-limit responses as terminal failures", () => {
        expect(generationSubmissionResponseError(429, "no available image quota")).toBeInstanceOf(GenerationSubmissionSafeFailure);
        expect(generationSubmissionResponseError(502, "图像生成服务触发了速率限制，需要等待一段时间")).toBeInstanceOf(GenerationSubmissionSafeFailure);
        expect(generationSubmissionResponseError(502, "status_code=429, no available image quota")).toBeInstanceOf(GenerationSubmissionSafeFailure);
    });

    it("keeps an ambiguous gateway failure in review instead of resubmitting", () => {
        expect(generationSubmissionResponseError(502, "Bad Gateway")).toBeInstanceOf(GenerationSubmissionUncertainError);
        expect(generationSubmissionResponseError(502, "status_code=502, Bad Gateway")).toBeInstanceOf(GenerationSubmissionUncertainError);
    });
});
