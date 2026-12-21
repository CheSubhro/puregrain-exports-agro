
import { ExportGlobalPresence } from "../models/exportGlobalPresence.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {asyncHandler} from "../utils/AsyncHandler.js";
import HttpStatus from "../utils/HttpStatus.js";

const getValidated = (req, key) => req.validated?.[key] ?? req[key];

// CREATE
const createExportGlobalPresence = asyncHandler(async (req, res) => {
    const body = getValidated(req, "body");

    const existing = await ExportGlobalPresence.findOne();

    if (existing) {
        throw new ApiError(
            HttpStatus.CONFLICT,
            "Export Global Presence content already exists. Please update the existing record."
        );
    }

    const content = await ExportGlobalPresence.create({
        ...body,
        createdBy: req.user?._id,
        updatedBy: req.user?._id,
    });

    return res.status(HttpStatus.CREATED).json(
        new ApiResponse(
            HttpStatus.CREATED,
            content,
            "Export Global Presence content created successfully"
        )
    );
});

// GET ADMIN CONTENT
const getExportGlobalPresence = asyncHandler(async (req, res) => {
    const content = await ExportGlobalPresence.findOne()
        .populate("createdBy", "name email")
        .populate("updatedBy", "name email");

    if (!content) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Export Global Presence content not found"
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            content,
            "Export Global Presence content fetched successfully"
        )
    );
});

// GET BY ID
const getExportGlobalPresenceById = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");

    const content = await ExportGlobalPresence.findById(id)
        .populate("createdBy", "name email")
        .populate("updatedBy", "name email");

    if (!content) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Export Global Presence content not found"
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            content,
            "Export Global Presence content fetched successfully"
        )
    );
});

// UPDATE
const updateExportGlobalPresence = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");
    const body = getValidated(req, "body");

    const content = await ExportGlobalPresence.findByIdAndUpdate(
        id,
        {
            $set: {
                ...body,
                updatedBy: req.user?._id,
            },
        },
        {
            new: true,
            runValidators: true,
        }
    )
        .populate("createdBy", "name email")
        .populate("updatedBy", "name email");

    if (!content) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Export Global Presence content not found"
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            content,
            "Export Global Presence content updated successfully"
        )
    );
});

// DELETE
const deleteExportGlobalPresence = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");

    const content = await ExportGlobalPresence.findByIdAndDelete(id);

    if (!content) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Export Global Presence content not found"
        );
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            null,
            "Export Global Presence content deleted successfully"
        )
    );
});

// PUBLIC CONTENT
const getPublicExportGlobalPresence = asyncHandler(async (req, res) => {
    const content = await ExportGlobalPresence.findOne({
        status: "published",
    }).lean();

    if (!content) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Published Export Global Presence content not found"
        );
    }

    const filterActive = (items = []) =>
        items
            .filter((item) => item.status === "active")
            .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));

    const publicContent = {
        ...content,
        exportCountries: filterActive(content.exportCountries),
        exportMarkets: filterActive(content.exportMarkets),
        exportCapabilities: filterActive(content.exportCapabilities),
        documentation: filterActive(content.documentation),
        logistics: filterActive(content.logistics),
        exportStatistics: [...(content.exportStatistics || [])].sort(
            (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)
        ),
    };

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            publicContent,
            "Public Export Global Presence content fetched successfully"
        )
    );
});

// STATS
const getExportGlobalPresenceStats = asyncHandler(async (req, res) => {
    const content = await ExportGlobalPresence.findOne().lean();

    const countActive = (items = []) =>
        items.filter((item) => item.status === "active").length;

    const stats = {
        exists: Boolean(content),
        status: content?.status || null,
        totalCountries: content?.exportCountries?.length || 0,
        activeCountries: countActive(content?.exportCountries),
        totalMarkets: content?.exportMarkets?.length || 0,
        activeMarkets: countActive(content?.exportMarkets),
        totalCapabilities: content?.exportCapabilities?.length || 0,
        activeCapabilities: countActive(content?.exportCapabilities),
        totalStatistics: content?.exportStatistics?.length || 0,
        totalDocuments: content?.documentation?.length || 0,
        activeDocuments: countActive(content?.documentation),
        totalLogistics: content?.logistics?.length || 0,
        activeLogistics: countActive(content?.logistics),
        lastUpdated: content?.updatedAt || null,
    };

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            stats,
            "Export Global Presence statistics fetched successfully"
        )
    );
});

export {
    createExportGlobalPresence,
    getExportGlobalPresence,
    getExportGlobalPresenceById,
    updateExportGlobalPresence,
    deleteExportGlobalPresence,
    getPublicExportGlobalPresence,
    getExportGlobalPresenceStats,
};
