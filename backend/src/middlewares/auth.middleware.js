import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";
import {ApiError} from "../utils/ApiError.js";
import {asyncHandler} from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

export const verifyJWT = asyncHandler(async (req, res, next) => {
    // 1. Read access token from HttpOnly cookie
    const token = req.cookies?.accessToken;

    if (!token) {
        throw new ApiError(
            HttpStatus.UNAUTHORIZED,
            "Unauthorized request. Access token is missing",
        );
    }

    // 2. Check JWT secret configuration
    const secret = process.env.ACCESS_TOKEN_SECRET;

    if (!secret) {
        throw new ApiError(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "Access token configuration is missing",
        );
    }

    // 3. Verify JWT
    let decodedToken;

    try {
        decodedToken = jwt.verify(token, secret);
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            throw new ApiError(HttpStatus.UNAUTHORIZED, "Access token has expired");
        }

        throw new ApiError(HttpStatus.UNAUTHORIZED, "Invalid access token");
    }

    // 4. Find authenticated user
    const user = await User.findById(decodedToken._id).select("-password -refreshToken");

    if (!user) {
        throw new ApiError(
            HttpStatus.UNAUTHORIZED,
            "User associated with this token no longer exists",
        );
    }

    // 5. Attach authenticated user to request
    req.user = user;

    // 6. Continue to next middleware/controller
    next();
});
