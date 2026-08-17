type ImageResultIdentity = {
    dataUrl?: string;
    remoteUrl?: string;
    serverUrl?: string;
    storageKey?: string;
};

export function dedupeImageResults<T extends ImageResultIdentity>(items: T[]) {
    const seen = new Set<string>();
    return items.filter((item) => {
        const identities = imageResultIdentities(item);
        if (!identities.length || identities.some((identity) => seen.has(identity))) return false;
        identities.forEach((identity) => seen.add(identity));
        return true;
    });
}

function imageResultIdentities(item: ImageResultIdentity) {
    return Array.from(new Set([item.storageKey, item.serverUrl, item.remoteUrl, item.dataUrl].flatMap(mediaAliases).filter(Boolean)));
}

function mediaAliases(value?: string) {
    const normalized = value?.trim();
    if (!normalized) return [];
    if (!normalized.startsWith("/") && !/^https?:\/\//i.test(normalized)) return [normalized];
    try {
        const parsed = new URL(normalized, "http://vozeb.local");
        const source = parsed.searchParams.get("url")?.trim();
        const values = source && /^https?:\/\//i.test(source) ? [normalized, source] : [normalized];
        return Array.from(new Set(values.flatMap((item) => [item, withoutQuery(item)])));
    } catch {
        return [normalized];
    }
}

function withoutQuery(value: string) {
    try {
        const parsed = new URL(value, "http://vozeb.local");
        parsed.search = "";
        parsed.hash = "";
        return parsed.pathname.startsWith("/") && !/^https?:\/\//i.test(value) ? parsed.pathname : parsed.toString();
    } catch {
        return value;
    }
}
