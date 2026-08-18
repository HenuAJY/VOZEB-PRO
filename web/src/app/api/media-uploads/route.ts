import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { isCreativeUploadMimeType } from "@/lib/creative-upload";
import { completeDirectMediaUpload, initializeDirectMediaUpload, type DirectMediaType } from "@/lib/server/direct-media-upload-service";
import { readRequestBodyBytes } from "@/lib/server/request-body-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ code: 401, data: null, msg: "请先登录" }, { status: 401 });
    try {
        const bytes = await readRequestBodyBytes(request, 64 * 1024);
        const body = JSON.parse(Buffer.from(bytes).toString("utf8")) as Record<string, unknown>;
        if (body.action === "complete") {
            const result = await completeDirectMediaUpload(user.id, String(body.intent || ""));
            return NextResponse.json({ code: 0, data: result, msg: "上传已完成" });
        }
        const type = body.type === "image" || body.type === "video" || body.type === "audio" ? body.type : "";
        const mimeType = String(body.mimeType || "").toLowerCase();
        if (!type || !isCreativeUploadMimeType(mimeType) || !mimeType.startsWith(`${type}/`)) throw new Error("上传文件类型不符合要求");
        const result = await initializeDirectMediaUpload(user.id, { type: type as DirectMediaType, mimeType, bytes: Number(body.bytes), originalName: typeof body.originalName === "string" ? body.originalName : undefined, persistent: body.persistent !== false });
        return NextResponse.json({ code: 0, data: result, msg: result ? "上传地址已创建" : "外部存储未启用" });
    } catch (error) {
        return NextResponse.json({ code: 400, data: null, msg: error instanceof Error ? error.message : "上传任务创建失败" }, { status: 400 });
    }
}
