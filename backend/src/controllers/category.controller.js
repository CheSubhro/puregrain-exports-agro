import mongoose from "mongoose";

import { Category } from "../models/category.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/Cloudinary.js";
import { getCache, setCache } from "../utils/Cache.js";
import HttpStatus from "../utils/HttpStatus.js";
import logger from "../utils/Logger.js";
import { capitalize, lowercase, truncate } from "../utils/StringUtils.js";

// Cache version
let categoryCacheVersion = 0;

const invalidateCategoryCache = () => {
    categoryCacheVersion += 1;
};

// Allowed statuses
const CATEGORY_STATUSES = ["draft", "active", "inactive"];

// Escape regex characters
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// Generate slug
const generateSlug = (value) => {
    return lowercase(String(value).trim())
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
};

// Validate status
const validateStatus = (status) => {
    const normalized = lowercase(String(status).trim());

    if (!CATEGORY_STATUSES.includes(normalized)) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            `Status must be one of: ${CATEGORY_STATUSES.join(", ")}`,
        );
    }

    return normalized;
};

// Validate ObjectId
const validateObjectId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid category ID");
    }
};

// Parse boolean values from JSON or FormData
const parseBoolean = (value, defaultValue = false) => {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }

    if (typeof value === "boolean") return value;

    return ["true", "1", "yes"].includes(lowercase(String(value).trim()));
};

// Normalize SEO keywords
const normalizeKeywords = (keywords) => {
    if (!keywords) return [];

    const keywordArray = Array.isArray(keywords) ? keywords : String(keywords).split(",");

    return [
        ...new Set(
            keywordArray.map((keyword) => String(keyword).trim().toLowerCase()).filter(Boolean),
        ),
    ];
};

// Parse SEO data
const parseSEO = (seo) => {
    if (!seo) return {};

    if (typeof seo === "string") {
        try {
            seo = JSON.parse(seo);
        } catch {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid SEO data");
        }
    }

    return {
        metaTitle: seo.metaTitle?.trim() || "",
        metaDescription: seo.metaDescription?.trim() || "",
        keywords: normalizeKeywords(seo.keywords),
    };
};

// Upload category image using existing Cloudinary utility
const uploadCategoryImage = async (file) => {
    if (!file?.path) return null;

    const uploadedImage = await uploadOnCloudinary(file.path, "categories");

    if (!uploadedImage?.url || !uploadedImage?.publicId) {
        throw new ApiError(HttpStatus.INTERNAL_SERVER_ERROR, "Category image upload failed");
    }

    return {
        url: uploadedImage.url,
        publicId: uploadedImage.publicId,
    };
};

// Safely delete Cloudinary image
const deleteCategoryImage = async (publicId) => {
    if (!publicId) return;

    try {
        const result = await deleteFromCloudinary(publicId);

        if (result?.result !== "ok" && result?.result !== "not found") {
            logger.error(`Cloudinary category image deletion was not confirmed: ${publicId}`);
        }

        return result;
    } catch (error) {
        logger.error(`Cloudinary category image deletion failed: ${publicId}`, error);

        return null;
    }
};

// Validate parent category
const validateParentCategory = async (parentCategory, categoryId = null) => {
    if (!parentCategory) return null;

    validateObjectId(parentCategory);

    if (categoryId && String(parentCategory) === String(categoryId)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "A category cannot be its own parent");
    }

    const parent = await Category.findById(parentCategory).select("_id");

    if (!parent) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Parent category not found");
    }

    // Prevent circular category hierarchy
    let currentParent = parent;
    const visited = new Set();

    while (currentParent) {
        const currentId = String(currentParent._id);

        if (categoryId && currentId === String(categoryId)) {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid parent category hierarchy");
        }

        if (visited.has(currentId)) break;

        visited.add(currentId);

        currentParent = await Category.findById(currentParent.parentCategory).select(
            "_id parentCategory",
        );
    }

    return parentCategory;
};

// Handle duplicate slug
const handleDuplicateKeyError = (error) => {
    if (error?.code === 11000) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "A category with this slug already exists");
    }

    throw error;
};

// Create Category
const createCategory = asyncHandler(async (req, res) => {
    const {
        name,
        slug,
        description,
        shortDescription,
        parentCategory,
        displayOrder,
        isFeatured,
        status,
        seo,
    } = req.body;

    if (!name?.trim()) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Category name is required");
    }

    const categorySlug = slug?.trim() ? generateSlug(slug) : generateSlug(name);

    if (!categorySlug) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Valid category slug is required");
    }

    const validatedParent = await validateParentCategory(parentCategory || null);

    const categoryData = {
        name: capitalize(name.trim()),
        slug: categorySlug,
        description: description?.trim() || "",
        shortDescription: shortDescription?.trim() || "",
        parentCategory: validatedParent,
        displayOrder: Math.max(0, Number(displayOrder) || 0),
        isFeatured: parseBoolean(isFeatured),
        status: status ? validateStatus(status) : "draft",
        seo: parseSEO(seo),
    };

    let uploadedImage = null;

    try {
        if (req.file) {
            uploadedImage = await uploadCategoryImage(req.file);
            categoryData.image = uploadedImage;
        }

        const category = await Category.create(categoryData);

        invalidateCategoryCache();

        logger.info(`Category created: ${category._id}`);

        return res
            .status(HttpStatus.CREATED)
            .json(new ApiResponse(HttpStatus.CREATED, category, "Category created successfully"));
    } catch (error) {
        if (uploadedImage?.publicId) {
            await deleteCategoryImage(uploadedImage.publicId);
        }

        handleDuplicateKeyError(error);
    }
});

// Get All Categories - Admin
const getAllCategories = asyncHandler(async (req, res) => {
    const {
        page = 1,
        limit = 10,
        search,
        status,
        parentCategory,
        isFeatured,
        sortBy = "createdAt",
        order = "desc",
    } = req.validated.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageLimit;

    const allowedSortFields = ["createdAt", "updatedAt", "name", "displayOrder", "status"];

    if (!allowedSortFields.includes(sortBy)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Invalid sort field");
    }

    const sortOrder = lowercase(order) === "asc" ? 1 : -1;

    const filter = {};

    if (search?.trim()) {
        const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

        filter.$or = [{ name: searchRegex }, { slug: searchRegex }, { description: searchRegex }];
    }

    if (status) {
        filter.status = validateStatus(status);
    }

    if (parentCategory !== undefined) {
        if (parentCategory === "null") {
            filter.parentCategory = null;
        } else {
            validateObjectId(parentCategory);
            filter.parentCategory = parentCategory;
        }
    }

    if (isFeatured !== undefined) {
        filter.isFeatured = parseBoolean(isFeatured);
    }

    const cacheKey = `category:list:v${categoryCacheVersion}:${JSON.stringify({
        currentPage,
        pageLimit,
        search,
        status,
        parentCategory,
        isFeatured,
        sortBy,
        sortOrder,
    })}`;

    const cachedData = getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedData, "Categories fetched successfully"));
    }

    const [categories, totalCategories] = await Promise.all([
        Category.find(filter)
            .populate("parentCategory", "name slug")
            .sort({ [sortBy]: sortOrder })
            .skip(skip)
            .limit(pageLimit)
            .lean(),

        Category.countDocuments(filter),
    ]);

    const result = {
        categories,
        pagination: {
            totalCategories,
            currentPage,
            totalPages: Math.ceil(totalCategories / pageLimit),
            pageLimit,
            hasNextPage: currentPage * pageLimit < totalCategories,
            hasPrevPage: currentPage > 1,
        },
    };

    setCache(cacheKey, result, 30);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, result, "Categories fetched successfully"));
});

// Get Single Category - Admin
const getCategoryById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateObjectId(id);

    const cacheKey = `category:details:v${categoryCacheVersion}:${id}`;

    const cachedCategory = getCache(cacheKey);

    if (cachedCategory) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedCategory, "Category fetched successfully"));
    }

    const category = await Category.findById(id).populate("parentCategory", "name slug").lean();

    if (!category) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Category not found");
    }

    setCache(cacheKey, category, 30);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, category, "Category fetched successfully"));
});

// Update Category
const updateCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const {
        name,
        slug,
        description,
        shortDescription,
        parentCategory,
        displayOrder,
        isFeatured,
        status,
        seo,
    } = req.body;

    validateObjectId(id);

    const category = await Category.findById(id);

    if (!category) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Category not found");
    }

    if (name !== undefined) {
        if (!name.trim()) {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Category name cannot be empty");
        }

        category.name = capitalize(name.trim());
    }

    if (slug !== undefined) {
        if (!slug.trim()) {
            throw new ApiError(HttpStatus.BAD_REQUEST, "Category slug cannot be empty");
        }

        category.slug = generateSlug(slug);
    }

    if (description !== undefined) {
        category.description = description.trim();
    }

    if (shortDescription !== undefined) {
        category.shortDescription = shortDescription.trim();
    }

    if (parentCategory !== undefined) {
        category.parentCategory = await validateParentCategory(parentCategory || null, id);
    }

    if (displayOrder !== undefined) {
        const orderValue = Number(displayOrder);

        if (!Number.isFinite(orderValue) || orderValue < 0) {
            throw new ApiError(
                HttpStatus.BAD_REQUEST,
                "Display order must be a valid non-negative number",
            );
        }

        category.displayOrder = orderValue;
    }

    if (isFeatured !== undefined) {
        category.isFeatured = parseBoolean(isFeatured);
    }

    if (status !== undefined) {
        category.status = validateStatus(status);
    }

    if (seo !== undefined) {
        category.seo = {
            ...(category.seo?.toObject?.() || {}),
            ...parseSEO(seo),
        };
    }

    const oldImagePublicId = category.image?.publicId;
    let newImage = null;

    if (req.file) {
        newImage = await uploadCategoryImage(req.file);
        category.image = newImage;
    }

    try {
        await category.save();
    } catch (error) {
        if (newImage?.publicId) {
            await deleteCategoryImage(newImage.publicId);
        }

        handleDuplicateKeyError(error);
    }

    // Delete old image after successful database update
    if (newImage && oldImagePublicId) {
        await deleteCategoryImage(oldImagePublicId);
    }

    invalidateCategoryCache();

    logger.info(`Category updated: ${category._id}`);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, category, "Category updated successfully"));
});

// Delete Category
const deleteCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;

    validateObjectId(id);

    const category = await Category.findById(id);

    if (!category) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Category not found");
    }

    // Prevent deletion if child categories exist
    const childCategoryExists = await Category.exists({
        parentCategory: id,
    });

    if (childCategoryExists) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "This category has child categories. Remove or reassign them first.",
        );
    }

    const imagePublicId = category.image?.publicId;

    await Category.findByIdAndDelete(id);

    if (imagePublicId) {
        await deleteCategoryImage(imagePublicId);
    }

    invalidateCategoryCache();

    logger.info(`Category deleted: ${id}`);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, null, "Category deleted successfully"));
});

// Get Public Categories - Website
const getPublicCategories = asyncHandler(async (req, res) => {
    const { featured, parentCategory } = req.validated.query;

    const filter = {
        status: "active",
    };

    if (featured !== undefined) {
        filter.isFeatured = parseBoolean(featured);
    }

    if (parentCategory === "null") {
        filter.parentCategory = null;
    } else if (parentCategory) {
        validateObjectId(parentCategory);
        filter.parentCategory = parentCategory;
    }

    const cacheKey = `category:public:list:v${categoryCacheVersion}:${JSON.stringify({
        featured,
        parentCategory,
    })}`;

    const cachedData = getCache(cacheKey);

    if (cachedData) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(
                    HttpStatus.OK,
                    cachedData,
                    "Public categories fetched successfully",
                ),
            );
    }

    const categories = await Category.find(filter)
        .select(
            "name slug description shortDescription image parentCategory displayOrder isFeatured seo",
        )
        .populate("parentCategory", "name slug")
        .sort({ displayOrder: 1, name: 1 })
        .lean();

    setCache(cacheKey, categories, 60);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, categories, "Public categories fetched successfully"));
});

// Get Public Category By Slug - Website
const getPublicCategoryBySlug = asyncHandler(async (req, res) => {
    const { slug } = req.validated.params;

    const cacheKey = `category:public:details:v${categoryCacheVersion}:${slug}`;

    const cachedCategory = getCache(cacheKey);

    if (cachedCategory) {
        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, cachedCategory, "Category fetched successfully"));
    }

    const category = await Category.findOne({
        slug: generateSlug(slug),
        status: "active",
    })
        .select(
            "name slug description shortDescription image parentCategory displayOrder isFeatured seo",
        )
        .populate("parentCategory", "name slug")
        .lean();

    if (!category) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Category not found");
    }

    setCache(cacheKey, category, 60);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, category, "Category fetched successfully"));
});

// Get Category Statistics - Admin Dashboard
const getCategoryStats = asyncHandler(async (req, res) => {
    const cacheKey = `category:stats:v${categoryCacheVersion}`;

    const cachedStats = getCache(cacheKey);

    if (cachedStats) {
        return res
            .status(HttpStatus.OK)
            .json(
                new ApiResponse(
                    HttpStatus.OK,
                    cachedStats,
                    "Category statistics fetched successfully",
                ),
            );
    }

    const [totalCategories, statusStats, featuredCategories, recentCategories] = await Promise.all([
        Category.countDocuments(),

        Category.aggregate([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                },
            },
        ]),

        Category.countDocuments({ isFeatured: true }),

        Category.find()
            .sort({ createdAt: -1 })
            .limit(5)
            .select("name slug status createdAt")
            .lean(),
    ]);

    const stats = {
        totalCategories,
        featuredCategories,
        statusBreakdown: statusStats,
        recentCategories: recentCategories.map((category) => ({
            ...category,
            name: truncate(category.name, 40),
        })),
    };

    setCache(cacheKey, stats, 30);

    return res
        .status(HttpStatus.OK)
        .json(new ApiResponse(HttpStatus.OK, stats, "Category statistics fetched successfully"));
});

export {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory,
    getPublicCategories,
    getPublicCategoryBySlug,
    getCategoryStats,
};
