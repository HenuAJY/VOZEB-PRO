const RESULT_LIST_KEYS = ["results", "images", "videos", "outputs", "items", "assets"] as const;
const RESULT_WRAPPER_KEYS = ["data", "result", "output", "task"] as const;

export function agentTaskResultItems(value: unknown) {
    const root = resultRecord(value);
    if (!root) return [{}];
    const items: Record<string, unknown>[] = [];

    const visit = (record: Record<string, unknown>, depth: number) => {
        if (items.length >= 10) return;
        const nested = RESULT_LIST_KEYS.map((key) => record[key]).find(Array.isArray);
        const records = Array.isArray(nested) ? nested.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item)) : [];
        if (records.length && depth < 4) {
            records.forEach((item) => visit(item, depth + 1));
            return;
        }
        const wrapper = RESULT_WRAPPER_KEYS.map((key) => resultRecord(record[key])).find((item): item is Record<string, unknown> => Boolean(item));
        if (wrapper && depth < 4) {
            visit(wrapper, depth + 1);
            return;
        }
        items.push(record);
    };

    visit(root, 0);
    return dedupeResultItems(items.length ? items : [root]);
}

function dedupeResultItems(items: Record<string, unknown>[]) {
    const seen = new Set<string>();
    return items.filter((item) => {
        const identities = [item.storageKey, item.remoteUrl, item.serverUrl, item.url, item.dataUrl].flatMap((value) => mediaAliases(value)).filter((value, index, values) => values.indexOf(value) === index);
        if (!identities.length) return true;
        if (identities.some((identity) => seen.has(identity))) return false;
        identities.forEach((identity) => seen.add(identity));
        return true;
    });
}

function mediaAliases(value: unknown) {
    const normalized = typeof value === "string" ? value.trim() : "";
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

function resultRecord(value: unknown) {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
