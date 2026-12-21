
import mongoose from "mongoose";

import { Product } from "../models/product.model.js";
import { Category } from "../models/category.model.js";
import { RiceVariety } from "../models/riceVariety.model.js";
import { Packaging } from "../models/packaging.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

import {
    uploadOnCloudinary,
    deleteFromCloudinary,
} from "../utils/Cloudinary.js";

import { getCache, setCache } from "../utils/Cache.js";
import logger from "../utils/Logger.js";

const PRODUCT_CACHE_TTL = 300;

let productCacheVersion = 0;

// --------------------------------------------------
// Cache Management
// --------------------------------------------------

const invalidateProductCache = () => {
    productCacheVersion += 1;
};

// --------------------------------------------------
// Helper Functions
// --------------------------------------------------

const slugify = (value) => {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
};

const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const validateObjectId = (id, fieldName = "Product ID") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            `Invalid ${fieldName}`,
        );
    }
};

const parseBoolean = (value) => {
    if (typeof value === "boolean") return value;

    if (typeof value === "string") {
        return ["true", "1", "yes"].includes(
            value.trim().toLowerCase(),
        );
    }

    return false;
};

const getRequestBody = (req) => {
    return req.validated?.body || req.body || {};
};

const getRequestParams = (req) => {
    return req.validated?.params || req.params || {};
};

const getRequestQuery = (req) => {
    return req.validated?.query || req.query || {};
};

// --------------------------------------------------
// Slug Generation
// --------------------------------------------------

const generateUniqueSlug = async (name, currentId = null) => {
    const baseSlug = slugify(name);

    if (!baseSlug) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Unable to generate a valid product slug",
        );
    }

    let slug = baseSlug;
    let counter = 1;

    while (true) {
        const query = { slug };

        if (currentId) {
            query._id = { $ne: currentId };
        }

        const existingProduct = await Product.findOne(query)
            .select("_id");

        if (!existingProduct) {
            return slug;
        }

        slug = `${baseSlug}-${counter}`;
        counter += 1;
    }
};

// --------------------------------------------------
// Category Validation
// --------------------------------------------------

const validateProductCategory = async (
    categoryId,
    requireActive = false,
) => {
    if (!categoryId) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Product category is required",
        );
    }

    validateObjectId(categoryId, "Category ID");

    const category = await Category.findById(categoryId)
        .select("_id name slug status");

    if (!category) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Selected category does not exist",
        );
    }

    if (requireActive && category.status !== "active") {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Product cannot be published under an inactive category",
        );
    }

    return category;
};

// --------------------------------------------------
// SEO Normalization
// --------------------------------------------------

const normalizeSEO = (seo = {}) => {
    return {
        metaTitle: seo.metaTitle || "",
        metaDescription: seo.metaDescription || "",
        keywords: seo.keywords || [],
    };
};

// --------------------------------------------------
// Cloudinary Image Helpers
// --------------------------------------------------

const uploadSingleImage = async (file) => {
    if (!file) return null;

    const uploadedImage = await uploadOnCloudinary(
        file.path,
        "products",
    );

    if (!uploadedImage?.url || !uploadedImage?.publicId) {
        throw new Error("Cloudinary image upload failed");
    }

    return {
        url: uploadedImage.url,
        publicId: uploadedImage.publicId,
    };
};

const uploadMultipleImages = async (files = []) => {
    const uploadedImages = [];

    try {
        for (const file of files) {
            const image = await uploadSingleImage(file);

            if (image) {
                uploadedImages.push(image);
            }
        }

        return uploadedImages;
    } catch (error) {
        await deleteCloudinaryImages(uploadedImages);

        throw error;
    }
};

const deleteCloudinaryImage = async (publicId) => {
    if (!publicId) return;

    try {
        const result = await deleteFromCloudinary(publicId);

        if (
            result?.result &&
            !["ok", "not found"].includes(result.result.toLowerCase())
        ) {
            logger.error(
                `Cloudinary image deletion failed: ${publicId}`,
            );
        }
    } catch (error) {
        logger.error(
            `Cloudinary image deletion error (${publicId}): ${error.message}`,
        );
    }
};

const deleteCloudinaryImages = async (images = []) => {
    const uniquePublicIds = [
        ...new Set(
            images
                .map((image) => image?.publicId)
                .filter(Boolean),
        ),
    ];

    await Promise.all(
        uniquePublicIds.map((publicId) =>
            deleteCloudinaryImage(publicId),
        ),
    );
};

// Rice Variety
const validateRiceVariety = async (riceVarietyId) => {
    if (!riceVarietyId) {
        return null;
    }

    const riceVariety = await RiceVariety.findOne({
        _id: riceVarietyId,
        status: "active",
    }).select("_id name status");

    if (!riceVariety) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Rice variety not found or not active");
    }

    return riceVariety._id;
};

// Packaging Options
const validatePackagingOptions = async (packagingIds = []) => {
    if (!Array.isArray(packagingIds)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Packaging options must be an array");
    }

    if (packagingIds.length === 0) {
        return [];
    }

    const uniqueIds = [...new Set(packagingIds.map(String))];

    if (uniqueIds.length !== packagingIds.length) {
        throw new ApiError(HttpStatus.BAD_REQUEST, "Duplicate Packaging IDs are not allowed");
    }

    const activePackagings = await Packaging.find({
        _id: { $in: uniqueIds },
        status: "active",
    })
        .select("_id")
        .lean();

    if (activePackagings.length !== uniqueIds.length) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "One or more Packaging IDs are invalid or inactive",
        );
    }

    return activePackagings.map((packaging) => packaging._id);
};

// --------------------------------------------------
// Duplicate Key Error Handler
// --------------------------------------------------

const handleDuplicateKeyError = (error) => {
    if (error?.code === 11000) {
        const field = Object.keys(error.keyPattern || {})[0];

        const message =
            field === "slug"
                ? "A product with this slug already exists"
                : `Duplicate value for ${field || "field"}`;

        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            message,
        );
    }

    throw error;
};

// --------------------------------------------------
// Create Product
// --------------------------------------------------

export const createProduct = asyncHandler(async (req, res) => {
    const body = getRequestBody(req);

    const {
        name,
        slug,
        productCode,
        category,
        riceVariety,
        packagingOptions,
        shortDescription,
        description,
        status = "draft",
        isFeatured = false,
        displayOrder = 0,
        tags = [],
        seo = {},
    } = body;

    await validateProductCategory(category, status === "published");

    const validatedRiceVariety = await validateRiceVariety(riceVariety);

    const validatedPackagingOptions = Object.prototype.hasOwnProperty.call(body, "packagingOptions")
        ? await validatePackagingOptions(packagingOptions)
        : [];

    const productSlug = slug ? await generateUniqueSlug(slug) : await generateUniqueSlug(name);

    const mainImageFile = req.files?.mainImage?.[0];
    const galleryImageFiles = req.files?.galleryImages || [];

    let uploadedMainImage = null;
    let uploadedGalleryImages = [];

    try {
        if (mainImageFile) {
            uploadedMainImage = await uploadSingleImage(mainImageFile);
        }

        uploadedGalleryImages = await uploadMultipleImages(galleryImageFiles);

        const product = await Product.create({
            name,
            slug: productSlug,
            productCode,
            category,
            riceVariety: validatedRiceVariety,
            packagingOptions: validatedPackagingOptions,
            shortDescription,
            description,
            mainImage: uploadedMainImage,
            galleryImages: uploadedGalleryImages,
            status,
            isFeatured: parseBoolean(isFeatured),
            displayOrder: Number(displayOrder) || 0,
            tags,
            seo: normalizeSEO(seo),
            createdBy: req.user?._id || null,
            updatedBy: req.user?._id || null,
        });

        invalidateProductCache();

        logger.info(`Product created successfully: ${product._id}`);

        return res
            .status(HttpStatus.CREATED)
            .json(new ApiResponse(HttpStatus.CREATED, product, "Product created successfully"));
    } catch (error) {
        await deleteCloudinaryImages([uploadedMainImage, ...uploadedGalleryImages]);

        handleDuplicateKeyError(error);
    }
});


// --------------------------------------------------
// Get All Products (Admin)
// --------------------------------------------------

export const getAllProducts = asyncHandler(async (req, res) => {
    const {
        page = 1,
        limit = 10,
        search,
        category,
        status,
        isFeatured,
        sortBy = "createdAt",
        order = "desc",
    } = getRequestQuery(req);

    const currentPage = Number(page);
    const pageLimit = Number(limit);
    const skip = (currentPage - 1) * pageLimit;

    const cacheKey = `products:${productCacheVersion}:admin:${JSON.stringify({
        currentPage,
        pageLimit,
        search,
        category,
        status,
        isFeatured,
        sortBy,
        order,
    })}`;

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res.status(HttpStatus.OK).json(
            new ApiResponse(
                HttpStatus.OK,
                cachedData,
                "Products fetched successfully",
            ),
        );
    }

    const filter = {};

    if (search) {
        filter.$or = [
            { name: { $regex: escapeRegex(search), $options: "i" } },
            { productCode: { $regex: escapeRegex(search), $options: "i" } },
            { description: { $regex: escapeRegex(search), $options: "i" } },
            { tags: { $regex: escapeRegex(search), $options: "i" } },
        ];
    }

    if (category) {
        validateObjectId(category, "Category ID");
        filter.category = category;
    }

    if (status) {
        filter.status = status;
    }

    if (isFeatured !== undefined) {
        filter.isFeatured = parseBoolean(isFeatured);
    }

    const allowedSortFields = [
        "createdAt",
        "updatedAt",
        "name",
        "displayOrder",
        "status",
    ];

    const safeSortBy = allowedSortFields.includes(sortBy)
        ? sortBy
        : "createdAt";

    const sortOrder = order === "asc" ? 1 : -1;

    const [products, totalProducts] = await Promise.all([
        Product.find(filter)
            .populate("category", "name slug")
            .populate(
                "packagingOptions",
                "name slug packagingCode packagingType material weightOptions image status",
            )
            .sort({ [safeSortBy]: sortOrder })
            .skip(skip)
            .limit(pageLimit)
            .lean(),

        Product.countDocuments(filter),
    ]);

    const result = {
        products,
        pagination: {
            totalProducts,
            currentPage,
            totalPages: Math.ceil(totalProducts / pageLimit),
            pageLimit,
            hasNextPage: currentPage * pageLimit < totalProducts,
            hasPrevPage: currentPage > 1,
        },
    };

    await setCache(cacheKey, result, PRODUCT_CACHE_TTL);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            result,
            "Products fetched successfully",
        ),
    );
});

// --------------------------------------------------
// Get Product By ID (Admin)
// --------------------------------------------------

export const getProductById = asyncHandler(async (req, res) => {
    const { id } = getRequestParams(req);

    validateObjectId(id);

    const product = await Product.findById(id)
        .populate("category", "name slug status")
        .populate(
            "packagingOptions",
            "name slug packagingCode packagingType material weightOptions image status",
        );

    if (!product) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Product not found",
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            product,
            "Product fetched successfully",
        ),
    );
});

// --------------------------------------------------
// Update Product
// --------------------------------------------------

export const updateProduct = asyncHandler(async (req, res) => {
    const { id } = getRequestParams(req);
    const body = getRequestBody(req);

    validateObjectId(id);

    const product = await Product.findById(id);

    if (!product) {
        throw new ApiError(HttpStatus.NOT_FOUND, "Product not found");
    }

    const {
        name,
        slug,
        productCode,
        category,
        riceVariety,
        packagingOptions,
        shortDescription,
        description,
        status,
        isFeatured,
        displayOrder,
        tags,
        seo,
        removeMainImage,
        removeGalleryImages = [],
    } = body;

    const effectiveCategory = category || product.category;

    const effectiveStatus = status || product.status;

    await validateProductCategory(effectiveCategory, effectiveStatus === "published");

    const hasRiceVariety = Object.prototype.hasOwnProperty.call(body, "riceVariety");
    const validatedRiceVariety = hasRiceVariety
        ? riceVariety === null || riceVariety === ""
            ? null
            : await validateRiceVariety(riceVariety)
        : undefined;

    const hasPackagingOptions = Object.prototype.hasOwnProperty.call(body, "packagingOptions");
    const validatedPackagingOptions = hasPackagingOptions
        ? await validatePackagingOptions(packagingOptions)
        : undefined;

    const mainImageFile = req.files?.mainImage?.[0];
    const galleryImageFiles = req.files?.galleryImages || [];

    let newMainImage = null;
    let newGalleryImages = [];

    const oldImagesToDelete = [];

    try {
        // Upload new Main Image
        if (mainImageFile) {
            newMainImage = await uploadSingleImage(mainImageFile);
        }

        // Upload new Gallery Images
        newGalleryImages = await uploadMultipleImages(galleryImageFiles);

        // Update basic fields
        if (name !== undefined) {
            product.name = name;
        }

        if (slug !== undefined) {
            product.slug = await generateUniqueSlug(slug, product._id);
        }

        if (name !== undefined && slug === undefined) {
            // Keep the existing slug unless explicitly changed.
            // No automatic slug change is performed.
        }

        if (productCode !== undefined) {
            product.productCode = productCode;
        }

        if (category !== undefined) {
            product.category = category;
        }

        if (hasRiceVariety) {
            product.riceVariety = validatedRiceVariety;
        }

        if (hasPackagingOptions) {
            product.packagingOptions = validatedPackagingOptions;
        }

        if (shortDescription !== undefined) {
            product.shortDescription = shortDescription;
        }

        if (description !== undefined) {
            product.description = description;
        }

        if (status !== undefined) {
            product.status = status;
        }

        if (isFeatured !== undefined) {
            product.isFeatured = parseBoolean(isFeatured);
        }

        if (displayOrder !== undefined) {
            product.displayOrder = Number(displayOrder);
        }

        if (tags !== undefined) {
            product.tags = tags;
        }

        if (seo !== undefined) {
            product.seo = {
                ...(product.seo?.toObject?.() || {}),
                ...normalizeSEO({
                    ...product.seo?.toObject?.(),
                    ...seo,
                }),
            };
        }

        // Replace Main Image
        if (newMainImage) {
            if (product.mainImage?.publicId) {
                oldImagesToDelete.push(product.mainImage);
            }

            product.mainImage = newMainImage;
        } else if (parseBoolean(removeMainImage)) {
            if (product.mainImage?.publicId) {
                oldImagesToDelete.push(product.mainImage);
            }

            product.mainImage = null;
        }

        // Remove selected Gallery Images
        if (removeGalleryImages.length > 0) {
            const removeIds = new Set(removeGalleryImages);

            const remainingImages = [];

            for (const image of product.galleryImages) {
                if (removeIds.has(image.publicId)) {
                    oldImagesToDelete.push(image);
                } else {
                    remainingImages.push(image);
                }
            }

            product.galleryImages = remainingImages;
        }

        // Append new Gallery Images
        if (newGalleryImages.length > 0) {
            product.galleryImages.push(...newGalleryImages);
        }

        product.updatedBy = req.user?._id || null;

        await product.save();

        // Delete old images only after successful database save
        await deleteCloudinaryImages(oldImagesToDelete);

        invalidateProductCache();

        logger.info(`Product updated successfully: ${product._id}`);

        return res
            .status(HttpStatus.OK)
            .json(new ApiResponse(HttpStatus.OK, product, "Product updated successfully"));
    } catch (error) {
        // Delete newly uploaded images if update fails
        await deleteCloudinaryImages([newMainImage, ...newGalleryImages]);

        handleDuplicateKeyError(error);
    }
});



// --------------------------------------------------
// Delete Product
// --------------------------------------------------

export const deleteProduct = asyncHandler(async (req, res) => {
    const { id } = getRequestParams(req);

    validateObjectId(id);

    const product = await Product.findById(id);

    if (!product) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Product not found",
        );
    }

    const imagesToDelete = [
        product.mainImage,
        ...(product.galleryImages || []),
    ];

    await Product.findByIdAndDelete(id);

    // Delete all associated Cloudinary images
    await deleteCloudinaryImages(imagesToDelete);

    invalidateProductCache();

    logger.info(`Product deleted successfully: ${id}`);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            null,
            "Product and associated images deleted successfully",
        ),
    );
});

// --------------------------------------------------
// Get Public Products
// --------------------------------------------------

export const getPublicProducts = asyncHandler(async (req, res) => {
    const {
        page = 1,
        limit = 12,
        search,
        category,
        featured,
        sortBy = "displayOrder",
        order = "asc",
    } = getRequestQuery(req);

    const currentPage = Number(page);
    const pageLimit = Number(limit);
    const skip = (currentPage - 1) * pageLimit;

    const cacheKey = `products:${productCacheVersion}:public:${JSON.stringify({
        currentPage,
        pageLimit,
        search,
        category,
        featured,
        sortBy,
        order,
    })}`;

    const cachedData = await getCache(cacheKey);

    if (cachedData) {
        return res.status(HttpStatus.OK).json(
            new ApiResponse(
                HttpStatus.OK,
                cachedData,
                "Products fetched successfully",
            ),
        );
    }

    const filter = {
        status: "published",
    };

    if (search) {
        filter.$or = [
            { name: { $regex: escapeRegex(search), $options: "i" } },
            { description: { $regex: escapeRegex(search), $options: "i" } },
            { tags: { $regex: escapeRegex(search), $options: "i" } },
        ];
    }

    if (category) {
        validateObjectId(category, "Category ID");
        filter.category = category;
    }

    if (featured !== undefined) {
        filter.isFeatured = parseBoolean(featured);
    }

    const allowedSortFields = [
        "createdAt",
        "name",
        "displayOrder",
    ];

    const safeSortBy = allowedSortFields.includes(sortBy)
        ? sortBy
        : "displayOrder";

    const sortOrder = order === "desc" ? -1 : 1;

    const [products, totalProducts] = await Promise.all([
        Product.find(filter)
            .populate({
                path: "category",
                select: "name slug status",
                match: { status: "active" },
            })
            .populate({
                path: "packagingOptions",
                select: "name slug packagingCode packagingType material weightOptions image",
                match: { status: "active" },
            })
            .sort({ [safeSortBy]: sortOrder })
            .skip(skip)
            .limit(pageLimit)
            .lean(),

        Product.countDocuments(filter),
    ]);

    // Exclude products whose category is inactive
    const activeCategoryProducts = products.filter(
        (product) => product.category,
    );

    const result = {
        products: activeCategoryProducts,
        pagination: {
            totalProducts: activeCategoryProducts.length,
            currentPage,
            totalPages: Math.ceil(
                activeCategoryProducts.length / pageLimit,
            ),
            pageLimit,
        },
    };

    await setCache(cacheKey, result, PRODUCT_CACHE_TTL);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            result,
            "Products fetched successfully",
        ),
    );
});

// --------------------------------------------------
// Get Public Product By Slug
// --------------------------------------------------

export const getPublicProductBySlug = asyncHandler(async (req, res) => {
    const { slug } = getRequestParams(req);

    const product = await Product.findOne({
        slug,
        status: "published",
    })
        .populate({
            path: "category",
            select: "name slug status",
            match: { status: "active" },
        })
        .populate({
            path: "packagingOptions",
            select: "name slug packagingCode packagingType material weightOptions image",
            match: { status: "active" },
        });

    if (!product || !product.category) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Product not found",
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            product,
            "Product fetched successfully",
        ),
    );
});

// --------------------------------------------------
// Product Statistics
// --------------------------------------------------

export const getProductStats = asyncHandler(async (req, res) => {
    const [
        totalProducts,
        draftProducts,
        publishedProducts,
        archivedProducts,
        featuredProducts,
        categoryStats,
    ] = await Promise.all([
        Product.countDocuments(),

        Product.countDocuments({ status: "draft" }),

        Product.countDocuments({ status: "published" }),

        Product.countDocuments({ status: "archived" }),

        Product.countDocuments({ isFeatured: true }),

        Product.aggregate([
            {
                $group: {
                    _id: "$category",
                    totalProducts: { $sum: 1 },
                },
            },
            {
                $lookup: {
                    from: "categories",
                    localField: "_id",
                    foreignField: "_id",
                    as: "category",
                },
            },
            {
                $unwind: {
                    path: "$category",
                    preserveNullAndEmptyArrays: true,
                },
            },
            {
                $project: {
                    _id: 0,
                    categoryId: "$_id",
                    categoryName: {
                        $ifNull: ["$category.name", "Unknown"],
                    },
                    totalProducts: 1,
                },
            },
            {
                $sort: {
                    totalProducts: -1,
                },
            },
        ]),
    ]);

    const stats = {
        totalProducts,
        draftProducts,
        publishedProducts,
        archivedProducts,
        featuredProducts,
        categoryStats,
    };

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            stats,
            "Product statistics fetched successfully",
        ),
    );
});
