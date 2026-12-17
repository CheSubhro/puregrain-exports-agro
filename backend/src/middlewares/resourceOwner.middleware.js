import mongoose from "mongoose";

import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

export const verifyResourceOwner = ({ model, ownerField = "createdBy", paramName = "id" }) => {
    if (!model) {
        throw new Error("A Mongoose model is required");
    }

    return asyncHandler(async (req, res, next) => {
        const resourceId = req.params[paramName];

        if (!mongoose.isValidObjectId(resourceId)) {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid resource ID");
        }

        const resource = await model.findById(resourceId).select(ownerField).lean();

        if (!resource) {
            throw new ApiError(HttpStatus.NOT_FOUND, "Resource not found");
        }

        const ownerId = resource[ownerField]?.toString();
        const currentUserId = req.user?._id?.toString();

        if (!currentUserId) {
            throw new ApiError(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        if (!ownerId || ownerId !== currentUserId) {
            throw new ApiError(
                HttpStatus.FORBIDDEN,
                "You are not authorized to access this resource",
            );
        }

        req.resource = resource;

        next();
    });
};
