import { PrivateLabeling } from "../models/privateLabeling.model.js";
import { Packaging } from "../models/packaging.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {asyncHandler} from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

import {
    uploadOnCloudinary,
    deleteFromCloudinary,
} from "../utils/Cloudinary.js";

const getValidated = (req, key) =>
    req.validated?.[key] ?? req[key];

const slugify = (value) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

const generateUniqueSlug = async (title, excludeId = null) => {
    const baseSlug = slugify(title);
    let slug = baseSlug;
    let counter = 1;

    while (
        await PrivateLabeling.exists({
            slug,
            ...(excludeId ? { _id: { $ne: excludeId } } : {}),
        })
    ) {
        slug = `${baseSlug}-${counter}`;
        counter += 1;
    }

    return slug;
};

const validatePackagingOptions = async (packagingIds = []) => {
    if (!Array.isArray(packagingIds)) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Packaging options must be an array",
        );
    }

    if (!packagingIds.length) return [];

    const uniqueIds = [...new Set(packagingIds.map(String))];

    if (uniqueIds.length !== packagingIds.length) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "Duplicate Packaging IDs are not allowed",
        );
    }

    const packagings = await Packaging.find({
        _id: { $in: uniqueIds },
        status: "active",
    })
        .select("_id")
        .lean();

    if (packagings.length !== uniqueIds.length) {
        throw new ApiError(
            HttpStatus.BAD_REQUEST,
            "One or more Packaging IDs are invalid or inactive",
        );
    }

    return packagings.map((item) => item._id);
};

const uploadImage = async (file, folder = "private-labeling") => {
    if (!file) return null;

    const result = await uploadOnCloudinary(file.path, folder);

    if (!result?.url || !result?.publicId) {
        throw new ApiError(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "Image upload failed",
        );
    }

    return {
        url: result.url,
        publicId: result.publicId,
    };
};

const uploadGalleryImages = async (files = []) => {
    const uploadedImages = [];

    try {
        for (const file of files) {
            const image = await uploadImage(file);

            if (image) uploadedImages.push(image);
        }

        return uploadedImages;
    } catch (error) {
        await Promise.allSettled(
            uploadedImages.map((image) =>
                deleteFromCloudinary(image.publicId),
            ),
        );

        throw error;
    }
};

const deleteImage = async (image) => {
    if (!image?.publicId) return;

    try {
        await deleteFromCloudinary(image.publicId);
    } catch {
        // Database operation should not fail because Cloudinary cleanup failed.
    }
};

const deleteImages = async (images = []) => {
    await Promise.allSettled(
        images.map((image) => deleteImage(image)),
    );
};

const cleanupUploadedImages = async (images = []) => {
    await deleteImages(images);
};

// CREATE
export const createPrivateLabeling = asyncHandler(async (req, res) => {
    const body = { ...getValidated(req, "body") };

    const mainFile = req.files?.mainImage?.[0];
    const galleryFiles = req.files?.galleryImages || [];

    let uploadedMainImage = null;
    let uploadedGalleryImages = [];

    try {
        if (Object.prototype.hasOwnProperty.call(body, "packagingOptions")) {
            body.packagingOptions = await validatePackagingOptions(
                body.packagingOptions,
            );
        }

        const slug = body.slug || await generateUniqueSlug(body.title);

        if (await PrivateLabeling.exists({ slug })) {
            throw new ApiError(
                HttpStatus.BAD_REQUEST,
                "Private Labeling slug already exists",
            );
        }

        uploadedMainImage = await uploadImage(mainFile);
        uploadedGalleryImages = await uploadGalleryImages(galleryFiles);

        const privateLabeling = await PrivateLabeling.create({
            ...body,
            slug,
            mainImage: uploadedMainImage,
            galleryImages: uploadedGalleryImages,
            createdBy: req.user?._id ?? null,
            updatedBy: req.user?._id ?? null,
        });

        return res.status(HttpStatus.CREATED).json(
            new ApiResponse(
                HttpStatus.CREATED,
                privateLabeling,
                "Private Labeling service created successfully",
            ),
        );
    } catch (error) {
        await cleanupUploadedImages([
            uploadedMainImage,
            ...uploadedGalleryImages,
        ]);

        throw error;
    }
});

// ADMIN: GET ALL
export const getAllPrivateLabelings = asyncHandler(async (req, res) => {
    const query = getValidated(req, "query");

    const {
        page = 1,
        limit = 10,
        search,
        status,
        isFeatured,
        sortBy = "displayOrder",
        sortOrder = "asc",
    } = query;

    const filter = {};

    if (status) filter.status = status;
    if (typeof isFeatured === "boolean") {
        filter.isFeatured = isFeatured;
    }

    if (search) {
        filter.$or = [
            { title: { $regex: search, $options: "i" } },
            { shortDescription: { $regex: search, $options: "i" } },
            { description: { $regex: search, $options: "i" } },
        ];
    }

    const skip = (page - 1) * limit;
    const sort = {
        [sortBy]: sortOrder === "asc" ? 1 : -1,
    };

    const [items, total] = await Promise.all([
        PrivateLabeling.find(filter)
            .populate(
                "packagingOptions",
                "name slug packagingCode packagingType material image status",
            )
            .populate("createdBy", "name email")
            .populate("updatedBy", "name email")
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .lean(),

        PrivateLabeling.countDocuments(filter),
    ]);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                privateLabelings: items,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                    hasNextPage: page * limit < total,
                    hasPrevPage: page > 1,
                },
            },
            "Private Labeling services fetched successfully",
        ),
    );
});

// ADMIN: GET BY ID
export const getPrivateLabelingById = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");

    const item = await PrivateLabeling.findById(id)
        .populate(
            "packagingOptions",
            "name slug packagingCode packagingType material weightOptions image status",
        )
        .populate("createdBy", "name email")
        .populate("updatedBy", "name email");

    if (!item) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Private Labeling service not found",
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            item,
            "Private Labeling details fetched successfully",
        ),
    );
});

// UPDATE
export const updatePrivateLabeling = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");
    const body = { ...getValidated(req, "body") };

    const item = await PrivateLabeling.findById(id);

    if (!item) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Private Labeling service not found",
        );
    }

    const mainFile = req.files?.mainImage?.[0];
    const galleryFiles = req.files?.galleryImages || [];

    let uploadedMainImage = null;
    let uploadedGalleryImages = [];

    try {
        if (Object.prototype.hasOwnProperty.call(body, "packagingOptions")) {
            body.packagingOptions = await validatePackagingOptions(
                body.packagingOptions,
            );
        }

        if (body.title && !body.slug) {
            body.slug = await generateUniqueSlug(body.title, id);
        }

        if (body.slug) {
            const slugExists = await PrivateLabeling.exists({
                slug: body.slug,
                _id: { $ne: id },
            });

            if (slugExists) {
                throw new ApiError(
                    HttpStatus.BAD_REQUEST,
                    "Private Labeling slug already exists",
                );
            }
        }

        if (mainFile) {
            uploadedMainImage = await uploadImage(mainFile);
        }

        uploadedGalleryImages = await uploadGalleryImages(galleryFiles);

        const oldMainImage = mainFile ? item.mainImage : null;

        Object.assign(item, body);

        if (uploadedMainImage) {
            item.mainImage = uploadedMainImage;
        }

        if (uploadedGalleryImages.length) {
            item.galleryImages.push(...uploadedGalleryImages);
        }

        item.updatedBy = req.user?._id ?? item.updatedBy;

        await item.save();

        if (oldMainImage) {
            await deleteImage(oldMainImage);
        }

        return res.status(HttpStatus.OK).json(
            new ApiResponse(
                HttpStatus.OK,
                item,
                "Private Labeling service updated successfully",
            ),
        );
    } catch (error) {
        await cleanupUploadedImages([
            uploadedMainImage,
            ...uploadedGalleryImages,
        ]);

        throw error;
    }
});

// DELETE
export const deletePrivateLabeling = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");

    const item = await PrivateLabeling.findById(id);

    if (!item) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Private Labeling service not found",
        );
    }

    await PrivateLabeling.findByIdAndDelete(id);

    await cleanupUploadedImages([
        item.mainImage,
        ...(item.galleryImages || []),
    ]);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            null,
            "Private Labeling service deleted successfully",
        ),
    );
});

// PUBLIC: GET ACTIVE SERVICES
export const getPublicPrivateLabelings = asyncHandler(async (req, res) => {
    const query = getValidated(req, "query");

    const {
        page = 1,
        limit = 10,
        search,
        isFeatured,
    } = query;

    const filter = { status: "active" };

    if (typeof isFeatured === "boolean") {
        filter.isFeatured = isFeatured;
    }

    if (search) {
        filter.$or = [
            { title: { $regex: search, $options: "i" } },
            { shortDescription: { $regex: search, $options: "i" } },
            { description: { $regex: search, $options: "i" } },
        ];
    }

    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
        PrivateLabeling.find(filter)
            .populate({
                path: "packagingOptions",
                select: "name slug packagingCode packagingType material weightOptions image",
                match: { status: "active" },
            })
            .select("-createdBy -updatedBy")
            .sort({ displayOrder: 1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        PrivateLabeling.countDocuments(filter),
    ]);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                privateLabelings: items,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                    hasNextPage: page * limit < total,
                    hasPrevPage: page > 1,
                },
            },
            "Public Private Labeling services fetched successfully",
        ),
    );
});

// PUBLIC: GET BY SLUG
export const getPublicPrivateLabelingBySlug = asyncHandler(async (req, res) => {
    const { slug } = getValidated(req, "params");

    const item = await PrivateLabeling.findOne({
        slug,
        status: "active",
    })
        .populate({
            path: "packagingOptions",
            select: "name slug packagingCode packagingType material weightOptions image",
            match: { status: "active" },
        })
        .select("-createdBy -updatedBy")
        .lean();

    if (!item) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Private Labeling service not found",
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            item,
            "Private Labeling service fetched successfully",
        ),
    );
});

// ADMIN: STATISTICS
export const getPrivateLabelingStats = asyncHandler(async (req, res) => {
    const [total, byStatus, featured] = await Promise.all([
        PrivateLabeling.countDocuments(),

        PrivateLabeling.aggregate([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                },
            },
        ]),

        PrivateLabeling.countDocuments({
            isFeatured: true,
            status: "active",
        }),
    ]);

    const statusCounts = byStatus.reduce((result, item) => {
        result[item._id] = item.count;
        return result;
    }, {});

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                total,
                draft: statusCounts.draft || 0,
                active: statusCounts.active || 0,
                inactive: statusCounts.inactive || 0,
                featured,
            },
            "Private Labeling statistics fetched successfully",
        ),
    );
});