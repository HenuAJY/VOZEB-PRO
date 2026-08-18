import { createHmac, timingSafeEqual } from "node:crypto";

import { createDatedMediaPath } from "@/lib/server/local-media-storage";
import { registerLocalMediaAsset } from "@/lib/server/local-media-registry";
import { createExternalMediaProviderReadUrl, createExternalMediaPublicUrl, externalMediaObjectKey } from "@/lib/server/object-storage-service";
import { assertObjectStorageConfigured, getObjectStorageRuntimeConfig } from "@/lib/server/object-storage-config";
import { headObject, signObjectUpload } from "@/lib/server/object-storage-client";

const INTENT_TTL_SECONDS = 15 * 60;
const MAX_BYTES = { image: 20 * 1024 * 1024, video: 200 * 1024 * 1024, audio: 30 * 1024 * 1024 } as const;

export type DirectMediaType = keyof typeof MAX_BYTES;

export async function initializeDirectMediaUpload(userId: string, input: { type: DirectMediaType; mimeType: string; bytes: number; originalName?: string; persistent: boolean }) {
    const config = await getObjectStorageRuntimeConfig();
    if (!config.enabled) return null;
    assertObjectStorageConfigured(config);
    const maxBytes = MAX_BYTES[input.type];
    if (!Number.isInteger(input.bytes) || input.bytes <= 0 || input.bytes > maxBytes) throw new Error("上传文件大小不符合要求");
    if (!input.mimeType.startsWith(`${input.type}/`)) throw new Error("上传文件类型不符合要求");
    const storageClass = input.persistent ? "permanent" : "temporary";
    const storageKey = createDatedMediaPath(storageClass, input.type, extensionFromMime(input.mimeType));
    const objectKey = externalMediaObjectKey(config, "reference", storageKey);
    const intent = encodeIntent({ userId, type: input.type, mimeType: input.mimeType, bytes: input.bytes, originalName: input.originalName?.slice(0, 160), storageKey, storageClass, expires: Math.floor(Date.now() / 1000) + INTENT_TTL_SECONDS });
    return { intent, storageKey, uploadUrl: await signObjectUpload(config, { key: objectKey, contentType: input.mimeType, expiresIn: INTENT_TTL_SECONDS }), expiresIn: INTENT_TTL_SECONDS };
}

export async function completeDirectMediaUpload(userId: string, intentValue: string) {
    const intent = decodeIntent(intentValue);
    if (!intent || intent.userId !== userId || intent.expires < Math.floor(Date.now() / 1000)) throw new Error("上传任务已失效，请重新上传");
    const config = await getObjectStorageRuntimeConfig();
    if (!config.enabled) throw new Error("外部存储未启用");
    assertObjectStorageConfigured(config);
    const objectKey = externalMediaObjectKey(config, "reference", intent.storageKey);
    const object = await headObject(config, objectKey);
    if (!object || object.bytes !== intent.bytes || object.mimeType !== intent.mimeType) throw new Error("OSS 文件校验失败");
    const registration = await registerLocalMediaAsset({
        storageKey: intent.storageKey,
        scope: "reference",
        storageClass: intent.storageClass,
        type: intent.type,
        ownerUserId: userId,
        originalName: intent.originalName,
        source: "user-upload",
        mimeType: intent.mimeType,
        bytes: object.bytes,
        storageProvider: "object",
        externalStorageId: config.id,
        externalObjectKey: objectKey,
        externalObjectOwned: true,
        externalSyncedAt: new Date().toISOString(),
    });
    const serverUrl = `/api/reference-assets/${registration.storageKey.split("/").map(encodeURIComponent).join("/")}`;
    const remoteUrl = await createExternalMediaPublicUrl(registration) || undefined;
    return { storageKey: registration.storageKey, bytes: registration.bytes, mimeType: registration.mimeType, storageKind: "object" as const, url: remoteUrl || serverUrl, serverUrl, remoteUrl, upstreamUrl: remoteUrl || await createExternalMediaProviderReadUrl(registration) };
}

type UploadIntent = { userId: string; type: DirectMediaType; mimeType: string; bytes: number; originalName?: string; storageKey: string; storageClass: "permanent" | "temporary"; expires: number };

function encodeIntent(intent: UploadIntent) {
    const payload = Buffer.from(JSON.stringify(intent)).toString("base64url");
    return `${payload}.${signature(payload)}`;
}

function decodeIntent(value: string): UploadIntent | null {
    const [payload, provided] = value.split(".");
    if (!payload || !provided) return null;
    const expected = signature(payload);
    const actual = Buffer.from(provided);
    const wanted = Buffer.from(expected);
    if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) return null;
    try {
        const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as UploadIntent;
        return value && typeof value.userId === "string" && typeof value.storageKey === "string" ? value : null;
    } catch {
        return null;
    }
}

function signature(payload: string) {
    const secret = process.env.VOZEB_PRO_ENCRYPTION_KEY?.trim();
    if (!secret) throw new Error("缺少媒体上传签名密钥");
    return createHmac("sha256", secret).update(`media-upload-v1\0${payload}`).digest("base64url");
}

function extensionFromMime(mimeType: string) {
    if (mimeType === "image/jpeg") return ".jpg";
    if (mimeType === "image/webp") return ".webp";
    if (mimeType === "image/gif") return ".gif";
    if (mimeType === "video/webm") return ".webm";
    if (mimeType === "video/quicktime") return ".mov";
    if (mimeType.startsWith("video/")) return ".mp4";
    if (mimeType === "audio/wav" || mimeType === "audio/x-wav") return ".wav";
    if (mimeType === "audio/ogg" || mimeType === "audio/opus") return ".ogg";
    if (mimeType === "audio/aac") return ".aac";
    if (mimeType === "audio/flac") return ".flac";
    if (mimeType.startsWith("audio/")) return ".mp3";
    return ".png";
}
