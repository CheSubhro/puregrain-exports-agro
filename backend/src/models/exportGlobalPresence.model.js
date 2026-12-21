
import mongoose, { Schema } from "mongoose";

const countrySchema = new Schema(
    {
        countryName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        countryCode: {
            type: String,
            trim: true,
            uppercase: true,
            maxlength: 3,
        },
        region: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1500,
        },
        products: [{ type: String, trim: true }],
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },
        isFeatured: {
            type: Boolean,
            default: false,
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: true }
);

const marketSchema = new Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        region: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1500,
        },
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: true }
);

const capabilitySchema = new Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1500,
        },
        category: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: true }
);

const statisticSchema = new Schema(
    {
        label: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        value: {
            type: Number,
            required: true,
            min: 0,
        },
        suffix: {
            type: String,
            trim: true,
            maxlength: 30,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 500,
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: true }
);

const documentationSchema = new Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },
        documentType: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1500,
        },
        issuingAuthority: {
            type: String,
            trim: true,
            maxlength: 150,
        },
        documentUrl: {
            type: String,
            trim: true,
            maxlength: 1000,
        },
        validUntil: {
            type: Date,
            default: null,
        },
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: true }
);

const logisticsSchema = new Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 1500,
        },
        details: [{ type: String, trim: true }],
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: true }
);

const seoSchema = new Schema(
    {
        metaTitle: {
            type: String,
            trim: true,
            maxlength: 70,
        },
        metaDescription: {
            type: String,
            trim: true,
            maxlength: 160,
        },
        keywords: [{ type: String, trim: true }],
    },
    { _id: false }
);

const exportGlobalPresenceSchema = new Schema(
    {
        title: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "Export & Global Presence",
        },
        shortDescription: {
            type: String,
            trim: true,
            maxlength: 500,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 5000,
        },

        exportCountries: {
            type: [countrySchema],
            default: [],
        },
        exportMarkets: {
            type: [marketSchema],
            default: [],
        },
        exportCapabilities: {
            type: [capabilitySchema],
            default: [],
        },
        exportStatistics: {
            type: [statisticSchema],
            default: [],
        },
        documentation: {
            type: [documentationSchema],
            default: [],
        },
        logistics: {
            type: [logisticsSchema],
            default: [],
        },

        status: {
            type: String,
            enum: ["draft", "published", "archived"],
            default: "draft",
        },
        seo: {
            type: seoSchema,
            default: () => ({}),
        },

        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        updatedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
    },
    { timestamps: true }
);

export const ExportGlobalPresence = mongoose.model(
    "ExportGlobalPresence",
    exportGlobalPresenceSchema
);
