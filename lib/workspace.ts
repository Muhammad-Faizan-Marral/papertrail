import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const WORKSPACE_COOKIE = "ai_doc_workspace_id";

export function getOrCreateWorkspaceId(req: NextRequest) {
  const existing = req.cookies.get(WORKSPACE_COOKIE)?.value;
  if (existing) {
    return { workspaceId: existing, isNew: false };
  }
  return { workspaceId: crypto.randomUUID(), isNew: true };
}

export function attachWorkspaceCookie(
  res: NextResponse,
  workspaceId: string,
  isNew: boolean
) {
  if (!isNew) return res;

  res.cookies.set(WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
  return res;
}
