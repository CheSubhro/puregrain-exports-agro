import fs from "fs/promises";
import { createHash } from "crypto";
import { z } from "zod";
import jwt from "jsonwebtoken";

import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/Cloudinary.js";
import HttpStatus from "../utils/HttpStatus.js";
import { generateCsrfToken } from "../middlewares/csrf.middleware.js";

// Registration validation schema
const registerSchema = z
    .object({
        fullName: z
            .string()
            .trim()
            .min(2, "Full name must be at least 2 characters")
            .max(100, "Full name cannot exceed 100 characters"),

        email: z
            .string()
            .trim()
            .email("Please provide a valid email address")
            .max(254, "Email is too long")
            .transform((value) => value.toLowerCase()),

        username: z
            .string()
            .trim()
            .min(3, "Username must be at least 3 characters")
            .max(30, "Username cannot exceed 30 characters")
            .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers and underscores")
            .transform((value) => value.toLowerCase()),

        password: z
            .string()
            .min(8, "Password must be at least 8 characters")
            .max(128, "Password cannot exceed 128 characters"),
    })
    .strict();

// Login validation schema
const loginSchema = z
    .object({
        identifier: z
            .string()
            .trim()
            .min(1, "Username or email is required")
            .max(254, "Invalid username or email")
            .transform((value) => value.toLowerCase()),

        password: z.string().min(1, "Password is required").max(128, "Invalid password"),
    })
    .strict();

// Remove temporary uploaded files
const cleanupFiles = async (files) => {
    if (!files) {
        return;
    }

    const allFiles = Object.values(files)
        .flat()
        .filter((file) => file?.path);

    await Promise.all(allFiles.map((file) => fs.unlink(file.path).catch(() => {})));
};

// Rollback uploaded Cloudinary images
const rollbackCloudinaryImages = async (images) => {
    const publicIds = images.map((image) => image?.publicId).filter(Boolean);

    await Promise.allSettled(publicIds.map((publicId) => deleteFromCloudinary(publicId)));
};

// Register new user
const registerUser = asyncHandler(async (req, res) => {
    let avatar = null;
    let coverImage = null;

    try {
        // 1. Validate request body
        const validationResult = registerSchema.safeParse(req.body);

        if (!validationResult.success) {
            throw new ApiError(HttpStatus.BAD_REQUEST, validationResult.error.issues[0].message);
        }

        const { fullName, email, username, password } = validationResult.data;

        // 2. Get uploaded image paths
        const avatarLocalPath = req.files?.avatar?.[0]?.path;
        const coverImageLocalPath = req.files?.coverImage?.[0]?.path;

        // 3. Check duplicate user
        const existedUser = await User.findOne({
            $or: [{ username }, { email }],
        }).lean();

        if (existedUser) {
            throw new ApiError(
                HttpStatus.CONFLICT,
                "User with this email or username already exists",
            );
        }

        // 4. Upload avatar if provided
        if (avatarLocalPath) {
            avatar = await uploadOnCloudinary(avatarLocalPath, "users/avatars");

            if (!avatar?.url || !avatar?.publicId) {
                throw new ApiError(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Failed to upload avatar image",
                );
            }
        }

        // 5. Upload cover image if provided
        if (coverImageLocalPath) {
            coverImage = await uploadOnCloudinary(coverImageLocalPath, "users/covers");

            if (!coverImage?.url || !coverImage?.publicId) {
                throw new ApiError(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Failed to upload cover image",
                );
            }
        }

        // 6. Create user
        const user = await User.create({
            fullName,
            email,
            username,
            password,

            avatar: {
                url: avatar?.url || "",
                publicId: avatar?.publicId || "",
            },

            coverImage: {
                url: coverImage?.url || "",
                publicId: coverImage?.publicId || "",
            },
        });

        // 7. Prepare safe response
        const createdUser = user.toObject();

        delete createdUser.password;
        delete createdUser.refreshToken;

        // 8. Send response
        return res
            .status(HttpStatus.CREATED)
            .json(new ApiResponse(HttpStatus.CREATED, createdUser, "User registered successfully"));
    } catch (error) {
        // Handle duplicate key errors
        if (error?.code === 11000) {
            error = new ApiError(
                HttpStatus.CONFLICT,
                "User with this email or username already exists",
            );
        }

        // Rollback uploaded Cloudinary images
        await rollbackCloudinaryImages([avatar, coverImage]);

        throw error;
    } finally {
        // Always clean up temporary files
        await cleanupFiles(req.files);
    }
});

// Login User
const loginUser = asyncHandler(async (req, res) => {
    // 1. Validate request body
    const validationResult = loginSchema.safeParse(req.body);

    if (!validationResult.success) {
        throw new ApiError(HttpStatus.BAD_REQUEST, validationResult.error.issues[0].message);
    }

    const { identifier, password } = validationResult.data;

    // 2. Find user by username or email
    const user = await User.findOne({
        $or: [{ username: identifier }, { email: identifier }],
    }).select("+password");

    // 3. Verify user existence
    if (!user) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, "Invalid username/email or password");
    }

    // 4. Verify password
    const isPasswordValid = await user.isPasswordCorrect(password);

    if (!isPasswordValid) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, "Invalid username/email or password");
    }

    // 5. Generate JWT Access & Refresh Tokens
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    // Store only the hashed refresh token in MongoDB
    user.refreshToken = createHash("sha256").update(refreshToken).digest("hex");

    await user.save({ validateBeforeSave: false });

    // 6. Prepare safe user data
    const safeUser = user.toObject();

    delete safeUser.password;
    delete safeUser.refreshToken;

    // 7. Set HttpOnly cookies
    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.COOKIE_SAME_SITE || "lax",
        path: "/",
    };

    res.cookie("accessToken", accessToken, {
        ...cookieOptions,
        maxAge: 15 * 60 * 1000,
    });

    res.cookie("refreshToken", refreshToken, {
        ...cookieOptions,
        maxAge: 10 * 24 * 60 * 60 * 1000,
    });

    // 8. Generate CSRF token bound to the raw refresh token
    req.csrfSessionId = refreshToken;

    const csrfToken = generateCsrfToken(req, res, {
        overwrite: true,
    });

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                user: safeUser,
                csrfToken,
            },
            "User logged in successfully",
        ),
    );
});

// Get Current User
const getCurrentUser = asyncHandler(async (req, res) => {
    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, req.user, "Current user fetched successfully"));
});

// Refresh Access Token
const refreshAccessToken = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies?.refreshToken;

    if (!incomingRefreshToken) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, "Refresh token is missing");
    }

    let decodedToken;

    try {
        decodedToken = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET);
    } catch (error) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token");
    }

    const user = await User.findById(decodedToken._id).select("+refreshToken");

    if (!user || !user.refreshToken) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, "Refresh token is no longer valid");
    }

    const incomingTokenHash = createHash("sha256").update(incomingRefreshToken).digest("hex");

    if (incomingTokenHash !== user.refreshToken) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, "Refresh token reuse detected");
    }

    // Rotate both tokens
    const newAccessToken = user.generateAccessToken();
    const newRefreshToken = user.generateRefreshToken();

    user.refreshToken = createHash("sha256").update(newRefreshToken).digest("hex");

    await user.save({ validateBeforeSave: false });

    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.COOKIE_SAME_SITE || "lax",
        path: "/",
    };

    res.cookie("accessToken", newAccessToken, {
        ...cookieOptions,
        maxAge: 15 * 60 * 1000,
    });

    res.cookie("refreshToken", newRefreshToken, {
        ...cookieOptions,
        maxAge: 10 * 24 * 60 * 60 * 1000,
    });

    // Rotate CSRF token for the new refresh token session
    req.csrfSessionId = newRefreshToken;

    const csrfToken = generateCsrfToken(req, res, {
        overwrite: true,
    });

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, { csrfToken }, "Access token refreshed successfully"));
});

// Logout User
const logoutUser = async (req, res) => {
    try {
        const incomingRefreshToken = req.cookies?.refreshToken;

        if (incomingRefreshToken) {
            let decodedToken;

            try {
                decodedToken = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET);
            } catch (error) {
                // Invalid or expired token.
                // Cookies will still be cleared below.
            }

            if (decodedToken?._id) {
                const incomingTokenHash = createHash("sha256")
                    .update(incomingRefreshToken)
                    .digest("hex");

                // Atomically revoke only the matching refresh-token session.
                await User.updateOne(
                    {
                        _id: decodedToken._id,
                        refreshToken: incomingTokenHash,
                    },
                    {
                        $unset: {
                            refreshToken: 1,
                        },
                    },
                );
            }
        }

        const isProduction = process.env.NODE_ENV === "production";

        const cookieOptions = {
            httpOnly: true,
            secure: isProduction,
            sameSite: process.env.COOKIE_SAME_SITE || "lax",
            path: "/",
        };

        res.clearCookie("accessToken", cookieOptions);
        res.clearCookie("refreshToken", cookieOptions);

        const csrfCookieName = isProduction ? "__Host-csrf-token" : "csrf-token";

        res.clearCookie(csrfCookieName, cookieOptions);

        return res.status(200).json({
            success: true,
            message: "User logged out successfully",
            data: null,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Unable to logout user",
        });
    }
};

export { 
    registerUser, 
    loginUser, 
    getCurrentUser, 
    refreshAccessToken, 
    logoutUser
};
