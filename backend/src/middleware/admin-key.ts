import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

const digest = (value: string) => createHash("sha256").update(value).digest();

// Diagnostic routes that query the ERP directly. The Flora apps never call
// them; without FLORA_ADMIN_KEY they do not exist, and with it they require
// the same value in the X-Flora-Admin-Key header.
export function requireAdminKey(req: Request, res: Response, next: NextFunction) {
    const expected = process.env.FLORA_ADMIN_KEY?.trim();

    if (!expected) {
        res.status(404).json({ success: false, message: "Endpoint nao encontrado." });
        return;
    }

    const provided = req.get("X-Flora-Admin-Key") ?? "";

    if (!timingSafeEqual(digest(provided), digest(expected))) {
        res.status(401).json({ success: false });
        return;
    }

    res.set("Cache-Control", "no-store");
    next();
}
