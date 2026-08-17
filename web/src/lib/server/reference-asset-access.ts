import { createHmac, timingSafeEqual } from "node:crypto";

import { REFERENCE_ASSET_SIGNATURE_PURPOSE } from "@/lib/reference-asset-url";
import { getLocalMediaRegistration } from "@/lib/server/local-media-registry";
import { createExternalMediaPublicUrl } from "@/lib/server/object-storage-service";

const SIGNED_URL_TTL_MS = 15 * 60 * 1000;
const SIGNED_URL_TTL_SECONDS = SIGNED_URL_TTL_MS / 1000;

export function createSignedReferenceAssetUrl(token: string, origin: string, now = Date.now()) {
    const secret = signingSecret();
    const normalizedOrigin = normalizeOrigin(origin);
    if (!secret || !normalizedOrigin || !token) return "";
    const expires = Math.floor((now + SIGNED_URL_TTL_MS) / 1000);
    const signature = sign(token, REFERENCE_ASSET_SIGNATURE_PURPOSE, expires, secret);
    const path = token.split("/").map(encodeURIComponent).join("/");
    return `${normalizedOrigin}/api/reference-assets/${path}?purpose=${REFERENCE_ASSET_SIGNATURE_PURPOSE}&expires=${expires}&signature=${signature}`;
}

export function signReferenceAssetInputUrl(value: string, origin: string, now = Date.now()) {
    const raw = value.trim();
    if (!raw) return "";
    let url: URL;
    try {
        url = new URL(raw, normalizeOrigin(origin));
    } catch {
        return raw;
    }
    const prefix = "/api/reference-assets/";
    if (!url.pathname.startsWith(prefix)) return raw;
    const token = url.pathname
        .slice(prefix.length)
        .split("/")
        .map((part) => decodeURIComponent(part))
        .join("/");
    return createSignedReferenceAssetUrl(token, origin, now) || raw;
}

export async function resolveReferenceAssetPublicUrl(value: string) {
    let url: URL;
    try {
        url = new URL(value, "https://vozeb.invalid");
    } catch {
        return "";
    }
    if (!url.pathname.startsWith("/api/reference-assets/")) return "";
    const token = url.pathname
        .slice("/api/reference-assets/".length)
        .split("/")
        .map((part) => decodeURIComponent(part))
        .join("/");
    try {
        const registration = await getLocalMediaRegistration(token);
        return registration ? (await createExternalMediaPublicUrl(registration)) || "" : "";
    } catch {
        return "";
    }
}

export function verifyReferenceAssetSignature(token: string, purpose: string | null, expiresValue: string | null, signature: string | null, now = Date.now()) {
    const secret = signingSecret();
    const expires = Number(expiresValue);
    const nowSeconds = Math.floor(now / 1000);
    if (!secret || !token || purpose !== REFERENCE_ASSET_SIGNATURE_PURPOSE || !signature || !Number.isInteger(expires) || expires <= nowSeconds || expires > nowSeconds + SIGNED_URL_TTL_SECONDS + 1) return false;
    const expected = Buffer.from(sign(token, purpose, expires, secret));
    const actual = Buffer.from(signature);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sign(token: string, purpose: string, expires: number, secret: string) {
    return createHmac("sha256", secret).update(`v1\0${purpose}\0${expires}\0${token}`).digest("base64url");
}

function signingSecret() {
    return process.env.VOZEB_PRO_REFERENCE_ASSET_SIGNING_KEY?.trim() || process.env.VOZEB_PRO_ENCRYPTION_KEY?.trim() || "";
}

function normalizeOrigin(value: string) {
    try {
        const url = new URL(value.trim());
        return url.protocol === "http:" || url.protocol === "https:" ? url.origin : "";
    } catch {
        return "";
    }
}
