import { Enquiry } from "../models/enquiry.model.js";
import { Product } from "../models/product.model.js";
import { RiceVariety } from "../models/riceVariety.model.js";

import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {asyncHandler} from "../utils/AsyncHandler.js";
import HttpStatus  from "../utils/HttpStatus.js";

const getValidated = (req, key) => req.validated?.[key] ?? req[key];

// Public: Submit Domestic / Export Enquiry
export const createEnquiry = asyncHandler(async (req, res) => {
    const body = getValidated(req, "body");

    if (body.product) {
        const productExists = await Product.exists({
            _id: body.product,
            status: "published",
        });

        if (!productExists) {
            throw new ApiError(
                HttpStatus.BAD_REQUEST,
                "Selected Product is invalid or unavailable",
            );
        }
    }

    if (body.riceVariety) {
        const varietyExists = await RiceVariety.exists({
            _id: body.riceVariety,
            status: "active",
        });

        if (!varietyExists) {
            throw new ApiError(
                HttpStatus.BAD_REQUEST,
                "Selected Rice Variety is invalid or unavailable",
            );
        }
    }

    const enquiry = await Enquiry.create({
        ...body,
        source: "website",
        status: "new",
        priority: "medium",
        statusHistory: [
            {
                status: "new",
                note: "Enquiry submitted through website",
            },
        ],
    });

    return res.status(HttpStatus.CREATED).json(
        new ApiResponse(
            HttpStatus.CREATED,
            enquiry,
            "Enquiry submitted successfully",
        ),
    );
});

// Admin: Get All Enquiries
export const getAllEnquiries = asyncHandler(async (req, res) => {
    const query = getValidated(req, "query");

    const {
        page = 1,
        limit = 10,
        search,
        enquiryType,
        category,
        status,
        priority,
        sortBy = "createdAt",
        sortOrder = "desc",
    } = query;

    const filter = {};

    if (enquiryType) filter.enquiryType = enquiryType;
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const { isRead } = req.query;

    if (category === "product-enquiry") {
        // Include older product enquiries created before
        // enquiryCategory was introduced.
        filter.enquiryCategory = {
            $in: ["product-enquiry", null],
        };
    } else if (category) {
        filter.enquiryCategory = category;
    }

    if (isRead !== undefined) {
        filter.isRead = isRead === "true";
    }

    if (search) {
        filter.$or = [
            { contactName: { $regex: search, $options: "i" } },
            { companyName: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { phone: { $regex: search, $options: "i" } },
            { message: { $regex: search, $options: "i" } },
        ];
    }

    const skip = (page - 1) * limit;
    const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

    const [enquiries, total] = await Promise.all([
        Enquiry.find(filter)
            .populate("product", "name slug productCode")
            .populate("riceVariety", "name slug varietyCode")
            .populate("assignedTo", "name email")
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .lean(),

        Enquiry.countDocuments(filter),
    ]);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                enquiries,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                    hasNextPage: page * limit < total,
                    hasPrevPage: page > 1,
                },
            },
            "Enquiries fetched successfully",
        ),
    );
});


// Admin: Get Enquiry Details
export const getEnquiryById = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");

    const enquiry = await Enquiry.findById(id)
        .populate("product", "name slug productCode mainImage")
        .populate("riceVariety", "name slug varietyCode riceType")
        .populate("assignedTo", "name email")
        .populate("statusHistory.changedBy", "name email");

    if (!enquiry) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Enquiry not found",
        );
    }

    if (
        enquiry.enquiryCategory !== "product-enquiry" &&
        !enquiry.isRead
    ) {
        enquiry.isRead = true;
        enquiry.readAt = new Date();

        await enquiry.save();
    }

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            enquiry,
            "Enquiry details fetched successfully",
        ),
    );
});


// Admin: Update Enquiry
export const updateEnquiry = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");
    const body = getValidated(req, "body");

    const enquiry = await Enquiry.findById(id);

    if (!enquiry) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Enquiry not found",
        );
    }

    if (body.assignedTo) {
        const User = (await import("../models/user.model.js")).User;

        const userExists = await User.exists({
            _id: body.assignedTo,
        });

        if (!userExists) {
            throw new ApiError(
                HttpStatus.BAD_REQUEST,
                "Assigned user not found",
            );
        }
    }

    if (body.status && body.status !== enquiry.status) {
        enquiry.statusHistory.push({
            status: body.status,
            changedBy: req.user?._id ?? req.user?.id ?? null,
            note: body.internalNotes || "",
            changedAt: new Date(),
        });
    }

    Object.assign(enquiry, body);

    await enquiry.save();

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            enquiry,
            "Enquiry updated successfully",
        ),
    );
});

// Admin: Delete Enquiry
export const deleteEnquiry = asyncHandler(async (req, res) => {
    const { id } = getValidated(req, "params");

    const enquiry = await Enquiry.findById(id);

    if (!enquiry) {
        throw new ApiError(
            HttpStatus.NOT_FOUND,
            "Enquiry not found",
        );
    }

    await Enquiry.findByIdAndDelete(id);

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            null,
            "Enquiry deleted successfully",
        ),
    );
});

// Admin: Enquiry Statistics
export const getEnquiryStats = asyncHandler(async (req, res) => {
    const [total, byStatus, byType, byPriority, recent] = await Promise.all([
        Enquiry.countDocuments(),

        Enquiry.aggregate([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                },
            },
        ]),

        Enquiry.aggregate([
            {
                $group: {
                    _id: "$enquiryType",
                    count: { $sum: 1 },
                },
            },
        ]),

        Enquiry.aggregate([
            {
                $group: {
                    _id: "$priority",
                    count: { $sum: 1 },
                },
            },
        ]),

        Enquiry.countDocuments({
            createdAt: {
                $gte: new Date(
                    new Date().setDate(new Date().getDate() - 30),
                ),
            },
        }),
    ]);

    const toCountObject = (items) =>
        items.reduce((result, item) => {
            result[item._id] = item.count;
            return result;
        }, {});

    return res.status(HttpStatus.OK).json(
        new ApiResponse(
            HttpStatus.OK,
            {
                total,
                new: byStatus.find((item) => item._id === "new")?.count || 0,
                last30Days: recent,
                byStatus: toCountObject(byStatus),
                byType: toCountObject(byType),
                byPriority: toCountObject(byPriority),
            },
            "Enquiry statistics fetched successfully",
        ),
    );
});

export const createContactMessage = asyncHandler(
    async (req, res) => {
        const body = getValidated(req, "body");

        const contactMessage = await Enquiry.create({
            ...body,

            enquiryCategory:
                body.enquiryCategory || "general-contact",

            enquiryType: undefined,

            status: "new",
            priority: "medium",

            source: "website",

            isRead: false,
            readAt: null,

            statusHistory: [
                {
                    status: "new",
                    changedAt: new Date(),
                    note: "Contact message submitted from website",
                },
            ],
        });

        return res.status(201).json(
            new ApiResponse(
                201,
                contactMessage,
                "Contact message submitted successfully"
            )
        );
    }
);