import type { NextFunction, Request, Response } from "express";

type Options = {
    windowMs: number;
    max: number;
    maxKeys?: number;
};

type Entry = { count: number; until: number };

// Fixed-window limiter kept in memory. One instance per route group, so each
// group counts its own requests per client IP (req.ip respects "trust proxy").
export function createRateLimiter({ windowMs, max, maxKeys = 5000 }: Options) {
    const entries = new Map<string, Entry>();

    return (req: Request, res: Response, next: NextFunction) => {
        const now = Date.now();
        const key = req.ip || "unknown";
        let entry = entries.get(key);

        if (entry && entry.until <= now) {
            entries.delete(key);
            entry = undefined;
        }

        if (!entry) {
            if (entries.size >= maxKeys) {
                for (const [item, value] of entries) {
                    if (value.until <= now) entries.delete(item);
                }
            }
            if (entries.size >= maxKeys) {
                res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
                res.status(429).json({ success: false, code: "RATE_LIMITED" });
                return;
            }
            entry = { count: 0, until: now + windowMs };
            entries.set(key, entry);
        }

        if (++entry.count > max) {
            res.set("Retry-After", String(Math.max(1, Math.ceil((entry.until - now) / 1000))));
            res.status(429).json({ success: false, code: "RATE_LIMITED" });
            return;
        }

        next();
    };
}
