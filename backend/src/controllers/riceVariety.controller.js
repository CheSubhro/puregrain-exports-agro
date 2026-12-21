import mongoose from "mongoose";

import { RiceVariety } from "../models/riceVariety.model.js";
import { Product } from "../models/product.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

import { getCache, setCache } from "../utils/Cache.js";
import logger from "../utils/Logger.js";

// Cache Configuration
const RICE_VARIETY_CACHE_TTL = 300;

let riceVarietyCacheVersion = 0;

const invalidateRiceVarietyCache = () => {
    riceVarietyCacheVersion += 1;
};

// Generate URL-friendly slug
const slugify = (value) => {
    return value
        .toString()
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");
};

// Generate unique slug
const generateUniqueSlug = async (value, excludeId = null) => {
    const baseSlug = slugify(value);

    let slug = baseSlug;
    let counter = 1;

    while (true) {
        const query = { slug };

        if (excludeId) {
            query._id = { $ne: excludeId };
        }

        const existing = await RiceVariety.findOne(query).select("_id");

        if (!existing) {
            return slug;
        }

        slug = `${baseSlug}-${counter}`;
        counter += 1;
    }
};

// Handle duplicate key errors
const isDuplicateKeyError = (error) => error?.code === 11000;

// Get authenticated user ID
const getUserId = (req) => {
    return req.user?._id || req.user?.id || null;
};

// --------------------------------------------------
// CREATE RICE VARIETY
// --------------------------------------------------

export const createRiceVariety = asyncHandler(async (req, res) => {
    const body = req.validated.body;

    const slug = await generateUniqueSlug(body.slug || body.name);

    const riceVariety = await RiceVariety.create({
        ...body,
        slug,
        createdBy: getUserId(req),
        updatedBy: getUserId(req),
    });

    invalidateRiceVarietyCache();

    logger.info(`Rice variety created: ${riceVariety.name}`);

    return res
        .status(HttpStatus.CREATED)
        .json(
            new ApiResponse(HttpStatus.CREATED, riceVariety, "Rice variety created successfully"),
        );
});

// --------------------------------------------------
// GET ALL RICE VARIETIES - ADMIN
// --------------------------------------------------

export const getAllRiceVarieties = asyncHandler(async (req, res) => {
    const { page, limit, search, status, riceType, isFeatured, sortBy, sortOrder } =
        req.validated.query;

    const cacheKey = `rice-varieties:${riceVarietyCacheVersion}:admin:${JSON.stringify(req.validated.query)}`;

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(HttpStatus.OK, cachedData, "Rice varieties fetched successfully"),
            );
    }

    const filter = {};

    if (status) filter.status = status;
    if (riceType) filter.riceType = riceType;

    if (isFeatured !== undefined) {
        filter.isFeatured = isFeatured === "true";
    }

    if (search) {
        filter.$text = { $search: search };
    }

    const sort = {
        [sortBy]: sortOrder === "asc" ? 1 : -1,
    };

    const skip = (page - 1) * limit;

    const [varieties, totalVarieties] = await Promise.all([
        RiceVariety.find(filter)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .populate("createdBy", "name email")
            .populate("updatedBy", "name email")
            .lean(),

        RiceVariety.countDocuments(filter),
    ]);

    const data = {
        varieties,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalVarieties / limit),
            totalVarieties,
            limit,
            hasNextPage: page * limit < totalVarieties,
            hasPrevPage: page > 1,
        },
    };

    await setCache(cacheKey, data, RICE_VARIETY_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, data, "Rice varieties fetched successfully"));
});

// --------------------------------------------------
// GET RICE VARIETY BY ID
// --------------------------------------------------

export const getRiceVarietyById = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;

    const riceVariety = await RiceVariety.findById(id)
        .populate("createdBy", "name email")
        .populate("updatedBy", "name email")
        .lean();

    if (!riceVariety) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Rice variety not found");
    }

    const linkedProducts = await Product.find({
        riceVariety: riceVariety._id,
    })
        .select("name slug productCode status")
        .lean();

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                ...riceVariety,
                products: linkedProducts,
            },
            "Rice variety fetched successfully",
        ),
    );
});

// --------------------------------------------------
// UPDATE RICE VARIETY
// --------------------------------------------------

export const updateRiceVariety = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const body = req.validated.body;

    const riceVariety = await RiceVariety.findById(id);

    if (!riceVariety) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Rice variety not found");
    }

    if (Object.keys(body).length === 0) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "No update data provided");
    }

    // Generate slug when name changes without an explicit slug
    if (body.name && !body.slug) {
        body.slug = await generateUniqueSlug(body.name, riceVariety._id);
    } else if (body.slug) {
        body.slug = await generateUniqueSlug(body.slug, riceVariety._id);
    }

    riceVariety.set({
        ...body,
        updatedBy: getUserId(req),
    });

    await riceVariety.save();

    invalidateRiceVarietyCache();

    logger.info(`Rice variety updated: ${riceVariety.name}`);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, riceVariety, "Rice variety updated successfully"));
});

// --------------------------------------------------
// DELETE RICE VARIETY
// --------------------------------------------------

export const deleteRiceVariety = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;

    const riceVariety = await RiceVariety.findById(id);

    if (!riceVariety) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Rice variety not found");
    }

    // Prevent deletion when products are linked
    const linkedProductsCount = await Product.countDocuments({
        riceVariety: riceVariety._id,
    });

    if (linkedProductsCount > 0) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            `Cannot delete this rice variety. ${linkedProductsCount} product(s) are linked to it.`,
        );
    }

    await RiceVariety.findByIdAndDelete(id);

    invalidateRiceVarietyCache();

    logger.info(`Rice variety deleted: ${riceVariety.name}`);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, null, "Rice variety deleted successfully"));
});

// --------------------------------------------------
// GET PUBLIC RICE VARIETIES
// --------------------------------------------------

export const getPublicRiceVarieties = asyncHandler(async (req, res) => {
    const { page, limit, search, riceType, isFeatured } = req.validated.query;

    const cacheKey = `rice-varieties:${riceVarietyCacheVersion}:public:${JSON.stringify(req.validated.query)}`;

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(HttpStatus.OK, cachedData, "Rice varieties fetched successfully"),
            );
    }

    const filter = {
        status: "active",
    };

    if (riceType) filter.riceType = riceType;

    if (isFeatured !== undefined) {
        filter.isFeatured = isFeatured === "true";
    }

    if (search) {
        filter.$text = { $search: search };
    }

    const skip = (page - 1) * limit;

    const [varieties, totalVarieties] = await Promise.all([
        RiceVariety.find(filter)
            .sort({ displayOrder: 1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select("-createdBy -updatedBy")
            .lean(),

        RiceVariety.countDocuments(filter),
    ]);

    const data = {
        varieties,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalVarieties / limit),
            totalVarieties,
            limit,
            hasNextPage: page * limit < totalVarieties,
            hasPrevPage: page > 1,
        },
    };

    await setCache(cacheKey, data, RICE_VARIETY_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, data, "Rice varieties fetched successfully"));
});

// --------------------------------------------------
// GET PUBLIC RICE VARIETY BY SLUG
// --------------------------------------------------

export const getPublicRiceVarietyBySlug = asyncHandler(async (req, res) => {
    const { slug } = req.validated.params;

    const cacheKey = `rice-varieties:${riceVarietyCacheVersion}:public:slug:${slug}`;

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedData, "Rice variety fetched successfully"));
    }

    const riceVariety = await RiceVariety.findOne({
        slug,
        status: "active",
    })
        .select("-createdBy -updatedBy")
        .lean();

    if (!riceVariety) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Rice variety not found");
    }

    const products = await Product.find({
        riceVariety: riceVariety._id,
        status: "published",
    })
        .select("name slug productCode shortDescription mainImage")
        .populate("category", "name slug")
        .sort({ displayOrder: 1, createdAt: -1 })
        .lean();

    const data = {
        ...riceVariety,
        products,
    };

    await setCache(cacheKey, data, RICE_VARIETY_CACHE_TTL);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, data, "Rice variety fetched successfully"));
});

// --------------------------------------------------
// RICE VARIETY STATISTICS
// --------------------------------------------------

export const getRiceVarietyStats = asyncHandler(async (req, res) => {
    const [
        totalVarieties,
        draftVarieties,
        activeVarieties,
        inactiveVarieties,
        basmatiVarieties,
        nonBasmatiVarieties,
        specialtyVarieties,
        featuredVarieties,
    ] = await Promise.all([
        RiceVariety.countDocuments(),
        RiceVariety.countDocuments({ status: "draft" }),
        RiceVariety.countDocuments({ status: "active" }),
        RiceVariety.countDocuments({ status: "inactive" }),
        RiceVariety.countDocuments({ riceType: "basmati" }),
        RiceVariety.countDocuments({ riceType: "non-basmati" }),
        RiceVariety.countDocuments({ riceType: "specialty" }),
        RiceVariety.countDocuments({ isFeatured: true }),
    ]);

    const data = {
        totalVarieties,
        status: {
            draft: draftVarieties,
            active: activeVarieties,
            inactive: inactiveVarieties,
        },
        riceTypes: {
            basmati: basmatiVarieties,
            nonBasmati: nonBasmatiVarieties,
            specialty: specialtyVarieties,
        },
        featured: featuredVarieties,
    };

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, data, "Rice variety statistics fetched successfully"));
});
