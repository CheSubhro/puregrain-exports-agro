import {ApiError} from "../utils/ApiError.js";
import {asyncHandler} from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

export const verifyResourceOwner = (paramName = "userId") =>
    asyncHandler(async (req, res, next) => {
        // Ensure authentication middleware has already run
        if (!req.user) {
            throw new ApiError(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        // Get resource owner ID from route parameters
        const resourceOwnerId = req.params[paramName];

        if (!resourceOwnerId) {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Resource owner ID is required");
        }

        // Compare authenticated user ID with resource owner ID
        const isOwner = req.user._id.toString() === resourceOwnerId.toString();

        if (!isOwner) {
            throw new ApiError(
                HttpStatus.FORBIDDEN,
                "You are not authorized to access this resource",
            );
        }

        next();
    });
