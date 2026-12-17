import mongoose from "mongoose";

import { Demo } from "../models/demo.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/Cloudinary.js";
import { getCache, setCache } from "../utils/Cache.js";
import HttpStatus from "../utils/HttpStatus.js";
import logger from "../utils/Logger.js";
import { capitalize, lowercase, truncate } from "../utils/StringUtils.js";

// Cache version
let demoCacheVersion = 0;

const invalidateDemoCache = () => {
    demoCacheVersion += 1;
};

// Allowed statuses
const DEMO_STATUSES = ["draft", "published", "archived"];

// Escape regex characters
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// Normalize tags
const normalizeTags = (tags) => {
    if (!tags) return [];

    const tagArray = Array.isArray(tags) ? tags : [tags];

    return [...new Set(tagArray.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))];
};

// Validate status
const validateStatus = (status) => {
    const normalizedStatus = lowercase(String(status).trim());

    if (!DEMO_STATUSES.includes(normalizedStatus)) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            `Status must be one of: ${DEMO_STATUSES.join(", ")}`,
        );
    }

    return normalizedStatus;
};

// Validate ObjectId
const validateObjectId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid demo ID");
    }
};

// Upload demo image as WebP
const uploadDemoImage = async (file) => {
    if (!file?.path) return null;

    const uploadedImage = await uploadOnCloudinary(file.path, "demos");

    if (!uploadedImage?.url || !uploadedImage?.publicId) {
        throw new ApiError(HttpStatus.INTERNAL_SERVER_ERROR, "Demo image upload failed");
    }

    return {
        url: uploadedImage.url,
        publicId: uploadedImage.publicId,
    };
};

// Safely delete Cloudinary image
const deleteDemoImage = async (publicId) => {
    if (!publicId) return;

    try {
        const result = await deleteFromCloudinary(publicId);

        if (result?.result !== "ok" && result?.result !== "not found") {
            logger.error(`Cloudinary image deletion was not confirmed: ${publicId}`);
        }

        return result;
    } catch (error) {
        logger.error(`Cloudinary image deletion failed: ${publicId}`, error);

        return null;
    }
};

// Create Demo
const createDemo = asyncHandler(async (req, res) => {
    const { title, description, status, tags } = req.body;

    if (!title?.trim()) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Title is required");
    }

    const demoData = {
        title: capitalize(title.trim()),
        description: description?.trim() || "",
        status: status ? validateStatus(status) : "draft",
        tags: normalizeTags(tags),
    };

    let uploadedImage = null;

    try {
        if (req.file) {
            uploadedImage = await uploadDemoImage(req.file);
            demoData.image = uploadedImage;
        }

        const demo = await Demo.create(demoData);

        invalidateDemoCache();

        logger.info(`Demo created: ${demo._id}`);

        return res
            .status(HttpStatus.CREATED)
            .json(new ApiResponse(HttpStatus.CREATED, demo, "Demo created successfully"));
    } catch (error) {
        // Roll back uploaded image if database creation fails
        if (uploadedImage?.publicId) {
            await deleteDemoImage(uploadedImage.publicId);
        }

        throw error;
    }
});

// Get All Demos
const getAllDemos = asyncHandler(async (req, res) => {
    const {
        page = 1,
        limit = 10,
        search,
        status,
        tag,
        sortBy = "createdAt",
        order = "desc",
    } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageLimit;

    const allowedSortFields = ["createdAt", "updatedAt", "title", "status"];

    if (!allowedSortFields.includes(sortBy)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid sort field");
    }

    const sortOrder = lowercase(order) === "asc" ? 1 : -1;

    const filter = {};

    if (search?.trim()) {
        const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

        filter.$or = [{ title: searchRegex }, { description: searchRegex }];
    }

    if (status) {
        filter.status = validateStatus(status);
    }

    if (tag?.trim()) {
        filter.tags = lowercase(tag.trim());
    }

    const cacheKey = `demo:list:v${demoCacheVersion}:${JSON.stringify({
        currentPage,
        pageLimit,
        search,
        status,
        tag,
        sortBy,
        sortOrder,
    })}`;

    const cachedData = getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedData, "Demos fetched successfully"));
    }

    const [demos, totalDemos] = await Promise.all([
        Demo.find(filter)
            .sort({ [sortBy]: sortOrder })
            .skip(skip)
            .limit(pageLimit)
            .lean(),

        Demo.countDocuments(filter),
    ]);

    const result = {
        demos,
        pagination: {
            totalDemos,
            currentPage,
            totalPages: Math.ceil(totalDemos / pageLimit),
            pageLimit,
            hasNextPage: currentPage * pageLimit < totalDemos,
            hasPrevPage: currentPage > 1,
        },
    };

    setCache(cacheKey, result, 30);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, result, "Demos fetched successfully"));
});

// Get Single Demo
const getDemoById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateObjectId(id);

    const cacheKey = `demo:details:v${demoCacheVersion}:${id}`;

    const cachedDemo = getCache(cacheKey);

    if (cachedDemo) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedDemo, "Demo fetched successfully"));
    }

    const demo = await Demo.findById(id).lean();

    if (!demo) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Demo not found");
    }

    setCache(cacheKey, demo, 30);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, demo, "Demo fetched successfully"));
});

// Update Demo
const updateDemo = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { title, description, status, tags } = req.body;

    validateObjectId(id);

    const demo = await Demo.findById(id);

    if (!demo) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Demo not found");
    }

    if (title !== undefined) {
        if (!title.trim()) {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Title cannot be empty");
        }

        demo.title = capitalize(title.trim());
    }

    if (description !== undefined) {
        demo.description = description.trim();
    }

    if (status !== undefined) {
        demo.status = validateStatus(status);
    }

    if (tags !== undefined) {
        demo.tags = normalizeTags(tags);
    }

    const oldImagePublicId = demo.image?.publicId;
    let newImage = null;

    // Upload new image first
    if (req.file) {
        newImage = await uploadDemoImage(req.file);
        demo.image = newImage;
    }

    try {
        await demo.save();
    } catch (error) {
        // Roll back new image if database update fails
        if (newImage?.publicId) {
            await deleteDemoImage(newImage.publicId);
        }

        throw error;
    }

    // Delete old image only after successful database update
    if (newImage && oldImagePublicId) {
        await deleteDemoImage(oldImagePublicId);
    }

    invalidateDemoCache();

    logger.info(`Demo updated: ${demo._id}`);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, demo, "Demo updated successfully"));
});

// Delete Demo
const deleteDemo = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateObjectId(id);

    const demo = await Demo.findById(id);

    if (!demo) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Demo not found");
    }

    const imagePublicId = demo.image?.publicId;

    // Delete database record first
    await Demo.findByIdAndDelete(id);

    // Delete associated Cloudinary image
    if (imagePublicId) {
        await deleteDemoImage(imagePublicId);
    }

    invalidateDemoCache();

    logger.info(`Demo deleted: ${id}`);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, null, "Demo deleted successfully"));
});

// Get Demo Statistics
const getDemoStats = asyncHandler(async (req, res) => {
    const cacheKey = `demo:stats:v${demoCacheVersion}`;

    const cachedStats = getCache(cacheKey);

    if (cachedStats) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(HttpStatus.OK, cachedStats, "Demo statistics fetched successfully"),
            );
    }

    const [totalDemos, statusStats, recentDemos] = await Promise.all([
        Demo.countDocuments(),

        Demo.aggregate([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                },
            },
        ]),

        Demo.find().sort({ createdAt: -1 }).limit(5).select("title status createdAt").lean(),
    ]);

    const stats = {
        totalDemos,
        statusBreakdown: statusStats,
        recentDemos: recentDemos.map((demo) => ({
            ...demo,
            title: truncate(demo.title, 40),
        })),
    };

    setCache(cacheKey, stats, 30);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, stats, "Demo statistics fetched successfully"));
});

export { createDemo, getAllDemos, getDemoById, updateDemo, deleteDemo, getDemoStats };
