
import { doubleCsrf } from "csrf-csrf";

const isProduction = process.env.NODE_ENV === "production";

if (!process.env.CSRF_SECRET) {
    throw new Error("CSRF_SECRET is not configured");
}

const {
    generateCsrfToken,
    doubleCsrfProtection,
} = doubleCsrf({
    getSecret: () => process.env.CSRF_SECRET,

    // Bind the CSRF token to the current refresh-token session.
    // Login/refresh controllers can override this during token rotation.
    getSessionIdentifier: (req) =>
        req.csrfSessionId ||
        req.cookies?.refreshToken ||
        req.cookies?.accessToken ||
        "anonymous",

    cookieName: isProduction
        ? "__Host-csrf-token"
        : "csrf-token",

    cookieOptions: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: 10 * 24 * 60 * 60 * 1000,
    },

    ignoredMethods: ["GET", "HEAD", "OPTIONS"],

    getCsrfTokenFromRequest: (req) =>
        req.headers["x-csrf-token"],
});

const csrfTokenHandler = (req, res) => {
    const csrfToken = generateCsrfToken(req, res);

    return res.status(200).json({
        success: true,
        message: "CSRF token generated successfully",
        data: {
            csrfToken,
        },
    });
};

export {
    csrfTokenHandler,
    doubleCsrfProtection,
    generateCsrfToken,
};
