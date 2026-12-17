import type { NextFunction, Request, Response } from 'express';

type PresetName = 'login' | 'otp' | 'register' | 'aiEstimate';

type Preset = {
    windowMs: number;
    max: number;
    label: string;
};

function presetFromEnv(
    name: PresetName,
    fallbackWindowMs: number,
    fallbackMax: number,
    label: string
): Preset {
    const max = Number(process.env[`RATE_LIMIT_${name.toUpperCase()}_MAX`]);
    const windowMinutes = Number(process.env[`RATE_LIMIT_${name.toUpperCase()}_MINUTES`]);
    return {
        max: Number.isInteger(max) && max > 0 ? max : fallbackMax,
        windowMs: Number.isFinite(windowMinutes) && windowMinutes > 0
            ? windowMinutes * 60_000
            : fallbackWindowMs,
        label
    };
}

const PRESETS: Record<PresetName, Preset> = {
    login: presetFromEnv('login', 5 * 60_000, 10, 'Too many login attempts'),
    otp: presetFromEnv('otp', 5 * 60_000, 10, 'Too many verification attempts'),
    register: presetFromEnv('register', 15 * 60_000, 3, 'Too many registration attempts'),
    aiEstimate: presetFromEnv('aiEstimate', 15 * 60_000, 20, 'Too many estimate requests')
};

// key -> (timestamp, expiry)
const buckets = new Map<string, Array<[number, number]>>();

function clientKey(req: Request): string {
    // Respect trust proxy (set via TRUST_PROXY in server.ts) so clients behind an
    // LB/CDN are keyed by real IP instead of the proxy IP.
    if (req.app.get('trust proxy') && req.ip !== req.socket.remoteAddress) {
        return `ip:${req.ip}`;
    }
    return `ip:${req.socket.remoteAddress ?? 'unknown'}`;
}

export function createRateLimiter(name: PresetName) {
    const { windowMs, max, label } = PRESETS[name];

    return function rateLimiter(req: Request, res: Response, next: NextFunction): void {
        const key = clientKey(req);
        const now = Date.now();
        const expiry = now + windowMs;

        let entries = buckets.get(key) ?? [];
        entries = entries.filter(([hitAt]) => hitAt > now - windowMs);
        entries.push([now, expiry]);

        if (entries.length > max) {
            const retryAfterSeconds = Math.ceil((expiry - now) / 1000);
            res.set('Retry-After', String(retryAfterSeconds));
            res.set('RateLimit-Policy', `${max};w=${Math.round(windowMs / 1000)}`);
            res.status(429).json({
                error: `${label}. Try again in ${retryAfterSeconds} seconds.`
            });
            return;
        }

        buckets.set(key, entries);
        // Opportunistic cleanup so the in-memory map does not grow unbounded.
        if (buckets.size > 10_000) {
            for (const [bucketKey, bucketEntries] of buckets) {
                if (bucketEntries.length === 0 || bucketEntries[bucketEntries.length - 1][1] < now) {
                    buckets.delete(bucketKey);
                }
            }
        }

        res.set('RateLimit-Limit', String(max));
        res.set('RateLimit-Remaining', String(Math.max(0, max - entries.length)));
        next();
    };
}

export const loginRateLimiter = createRateLimiter('login');
export const otpRateLimiter = createRateLimiter('otp');
export const registerRateLimiter = createRateLimiter('register');
export const aiEstimateRateLimiter = createRateLimiter('aiEstimate');
