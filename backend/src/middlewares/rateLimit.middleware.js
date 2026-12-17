import rateLimit from "express-rate-limit";

const createRateLimitHandler = (message) => {
    return (req, res) => {
        return res.status(429).json({
            success: false,
            statusCode: 429,
            message,
        });
    };
};

// Login: Maximum 5 failed attempts in 15 minutes
export const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: createRateLimitHandler("Too many login attempts. Please try again after 15 minutes."),
});

// Registration: Maximum 10 requests per hour
export const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler("Too many registration requests. Please try again later."),
});

// Refresh Token: Maximum 30 requests in 15 minutes
export const refreshTokenLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler("Too many token refresh requests. Please try again later."),
});
