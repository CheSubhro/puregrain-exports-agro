import mongoose from "mongoose";

import { Packaging } from "../models/packaging.model.js";
import { Product } from "../models/product.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/Cloudinary.js";

import { getCache, setCache } from "../utils/Cache.js";

import logger from "../utils/Logger.js";

// Cache Configuration
const PACKAGING_CACHE_TTL = 300;
let packagingCacheVersion = 1;

const getPackagingCacheKey = (key) => `packagings:v${packagingCacheVersion}:${key}`;

const invalidatePackagingCache = () => {
    packagingCacheVersion += 1;
};

// Generate Slug
const slugify = (value) => {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
};

// Generate Unique Slug
const generateUniqueSlug = async (name, excludeId = null) => {
    const baseSlug = slugify(name);
    let slug = baseSlug;
    let counter = 1;

    while (true) {
        const query = { slug };

        if (excludeId) {
            query._id = { $ne: excludeId };
        }

        const existing = await Packaging.exists(query);

        if (!existing) break;

        slug = `${baseSlug}-${counter}`;
        counter++;
    }

    return slug;
};

// Upload Packaging Image
const uploadPackagingImage = async (file) => {
    if (!file) return null;

    const uploadedImage = await uploadOnCloudinary(file.path, "packagings");

    if (!uploadedImage?.url || !uploadedImage?.publicId) {
        throw new ApiError(HttpStatus.INTERNAL_SERVER_ERROR, "Packaging image upload failed");
    }

    return {
        url: uploadedImage.url,
        publicId: uploadedImage.publicId,
    };
};

// Delete Single Cloudinary Image
const deletePackagingImage = async (publicId) => {
    if (!publicId) return;

    try {
        await deleteFromCloudinary(publicId);
    } catch (error) {
        logger.error("Packaging image deletion failed", {
            publicId,
            error: error.message,
        });
    }
};

// Delete Newly Uploaded Image When Operation Fails
const cleanupUploadedImage = async (image) => {
    if (image?.publicId) {
        await deletePackagingImage(image.publicId);
    }
};

// CREATE PACKAGING
export const createPackaging = asyncHandler(async (req, res) => {
    const body = { ...req.validated.body };

    // Generate unique slug
    body.slug = body.slug
        ? await generateUniqueSlug(body.slug)
        : await generateUniqueSlug(body.name);

    // Upload image if provided
    let uploadedImage = null;

    if (req.file) {
        uploadedImage = await uploadPackagingImage(req.file);
        body.image = uploadedImage;
    }

    try {
        const packaging = await Packaging.create({
            ...body,
            createdBy: req.user._id,
        });

        invalidatePackagingCache();

        return res
            .status(HttpStatus.CREATED)
            .json(new ApiResponse(HttpStatus.CREATED, packaging, "Packaging created successfully"));
    } catch (error) {
        await cleanupUploadedImage(uploadedImage);
        throw error;
    }
});

// GET ALL PACKAGINGS - ADMIN
export const getAllPackagings = asyncHandler(async (req, res) => {
    const query = req.validated.query;

    const { page, limit, search, status, packagingType, material, isFeatured, sortBy, sortOrder } =
        query;

    const cacheKey = getPackagingCacheKey(`admin:${JSON.stringify(query)}`);

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedData, "Packagings fetched successfully"));
    }

    const filter = {};

    if (status && status !== "all") {
        filter.status = status;
    }

    if (packagingType) {
        filter.packagingType = packagingType;
    }

    if (material) {
        filter.material = material;
    }

    if (typeof isFeatured === "boolean") {
        filter.isFeatured = isFeatured;
    }

    if (search) {
        filter.$text = { $search: search };
    }

    const sort = {
        [sortBy]: sortOrder === "asc" ? 1 : -1,
    };

    const skip = (page - 1) * limit;

    const [packagings, total] = await Promise.all([
        Packaging.find(filter)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .populate("createdBy", "name email")
            .populate("updatedBy", "name email")
            .lean(),

        Packaging.countDocuments(filter),
    ]);

    const responseData = {
        packagings,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1,
        },
    };

    await setCache(cacheKey, responseData, PACKAGING_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, responseData, "Packagings fetched successfully"));
});

// GET PACKAGING BY ID
export const getPackagingById = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;

    const cacheKey = getPackagingCacheKey(`detail:${id}`);

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedData, "Packaging fetched successfully"));
    }

    const packaging = await Packaging.findById(id)
        .populate("createdBy", "name email")
        .populate("updatedBy", "name email")
        .lean();

    if (!packaging) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Packaging not found");
    }

    await setCache(cacheKey, packaging, PACKAGING_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, packaging, "Packaging fetched successfully"));
});

// UPDATE PACKAGING
export const updatePackaging = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const body = { ...req.validated.body };

    const packaging = await Packaging.findById(id);

    if (!packaging) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Packaging not found");
    }

    // Generate a new slug when name changes
    if (body.name && body.name !== packaging.name && !body.slug) {
        body.slug = await generateUniqueSlug(body.name, id);
    } else if (body.slug) {
        body.slug = await generateUniqueSlug(body.slug, id);
    }

    let uploadedImage = null;
    const oldImagePublicId = packaging.image?.publicId;

    if (req.file) {
        uploadedImage = await uploadPackagingImage(req.file);
        body.image = uploadedImage;
    }

    try {
        Object.assign(packaging, body);
        packaging.updatedBy = req.user._id;

        await packaging.save();

        // Delete old image only after successful database update
        if (uploadedImage && oldImagePublicId) {
            await deletePackagingImage(oldImagePublicId);
        }

        invalidatePackagingCache();

        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, packaging, "Packaging updated successfully"));
    } catch (error) {
        await cleanupUploadedImage(uploadedImage);
        throw error;
    }
});

// DELETE PACKAGING
export const deletePackaging = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;

    const packaging = await Packaging.findById(id);

    if (!packaging) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Packaging not found");
    }

    const linkedProduct = await Product.exists({
        packagingOptions: id,
    });

    if (linkedProduct) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Cannot delete this Packaging because it is assigned to one or more Products",
        );
    }

    await Packaging.findByIdAndDelete(id);

    if (packaging.image?.publicId) {
        await deletePackagingImage(packaging.image.publicId);
    }

    invalidatePackagingCache();

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, null, "Packaging deleted successfully"));
});

// PUBLIC PACKAGING LIST
export const getPublicPackagings = asyncHandler(async (req, res) => {
    const query = req.validated.query;

    const { page, limit, search, packagingType, material, isFeatured, sortBy, sortOrder } = query;

    const cacheKey = getPackagingCacheKey(`public:${JSON.stringify(query)}`);

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(
                    HttpStatus.OK,
                    cachedData,
                    "Public packagings fetched successfully",
                ),
            );
    }

    const filter = {
        status: "active",
    };

    if (packagingType) {
        filter.packagingType = packagingType;
    }

    if (material) {
        filter.material = material;
    }

    if (typeof isFeatured === "boolean") {
        filter.isFeatured = isFeatured;
    }

    if (search) {
        filter.$text = { $search: search };
    }

    const sort = {
        [sortBy]: sortOrder === "asc" ? 1 : -1,
    };

    const skip = (page - 1) * limit;

    const [packagings, total] = await Promise.all([
        Packaging.find(filter)
            .select("-createdBy -updatedBy -__v")
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .lean(),

        Packaging.countDocuments(filter),
    ]);

    const responseData = {
        packagings,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1,
        },
    };

    await setCache(cacheKey, responseData, PACKAGING_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(
            new ApiResponse(HttpStatus.OK, responseData, "Public packagings fetched successfully"),
        );
});

// PUBLIC PACKAGING DETAILS BY SLUG
export const getPublicPackagingBySlug = asyncHandler(async (req, res) => {
    const { slug } = req.validated.params;

    const cacheKey = getPackagingCacheKey(`public:slug:${slug}`);

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedData, "Packaging fetched successfully"));
    }

    const packaging = await Packaging.findOne({
        slug,
        status: "active",
    })
        .select("-createdBy -updatedBy -__v")
        .lean();

    if (!packaging) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Packaging not found");
    }

    await setCache(cacheKey, packaging, PACKAGING_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, packaging, "Packaging fetched successfully"));
});

// PACKAGING STATISTICS
export const getPackagingStats = asyncHandler(async (req, res) => {
    const cacheKey = getPackagingCacheKey("stats");

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(
                    HttpStatus.OK,
                    cachedData,
                    "Packaging statistics fetched successfully",
                ),
            );
    }

    const [total, draft, active, inactive, featured, typeStats, materialStats] = await Promise.all([
        Packaging.countDocuments(),

        Packaging.countDocuments({ status: "draft" }),

        Packaging.countDocuments({ status: "active" }),

        Packaging.countDocuments({ status: "inactive" }),

        Packaging.countDocuments({ isFeatured: true }),

        Packaging.aggregate([
            {
                $group: {
                    _id: "$packagingType",
                    count: { $sum: 1 },
                },
            },
        ]),

        Packaging.aggregate([
            {
                $group: {
                    _id: "$material",
                    count: { $sum: 1 },
                },
            },
        ]),
    ]);

    const stats = {
        total,
        draft,
        active,
        inactive,
        featured,
        byType: typeStats,
        byMaterial: materialStats,
    };

    await setCache(cacheKey, stats, PACKAGING_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, stats, "Packaging statistics fetched successfully"));
});
