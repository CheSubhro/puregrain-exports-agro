import { Router } from "express";

import {
    registerUser,
    loginUser,
    getCurrentUser,
    refreshAccessToken,
    logoutUser,
} from "../controllers/user.controller.js";

import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

import {
    loginLimiter,
    registerLimiter,
    refreshTokenLimiter,
} from "../middlewares/rateLimit.middleware.js";

const router = Router();

// Registration
router.post(
    "/register",
    registerLimiter,
    upload.fields([
        {
            name: "avatar",
            maxCount: 1,
        },
        {
            name: "coverImage",
            maxCount: 1,
        },
    ]),
    registerUser,
);

// Login
router.post("/login", loginLimiter, loginUser);

// Get current authenticated user
router.get("/me", verifyJWT, getCurrentUser);

// Refresh Access Token
router.post("/refresh-token", refreshTokenLimiter, refreshAccessToken);

// Logout
router.post("/logout", logoutUser);

export default router;
