import mongoose, { Schema } from "mongoose";

const imageSchema = new Schema(
    {
        url: {
            type: String,
            required: true,
            trim: true,
        },

        publicId: {
            type: String,
            required: true,
            trim: true,
        },
    },
    {
        _id: false,
    },
);

const serviceItemSchema = new Schema(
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
            maxlength: 1000,
            default: "",
        },
    },
    {
        _id: false,
    },
);

const processStepSchema = new Schema(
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
            maxlength: 1000,
            default: "",
        },

        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    {
        _id: false,
    },
);

const privateLabelingSchema = new Schema(
    {
        title: {
            type: String,
            required: [true, "Private labeling title is required"],
            trim: true,
            maxlength: 150,
        },

        slug: {
            type: String,
            required: [true, "Slug is required"],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 160,
        },

        shortDescription: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "",
        },

        description: {
            type: String,
            trim: true,
            maxlength: 5000,
            default: "",
        },

        services: {
            type: [serviceItemSchema],
            default: [],
        },

        customizationOptions: {
            type: [String],
            default: [],
        },

        brandingFacilities: {
            type: [String],
            default: [],
        },

        packagingOptions: {
            type: [
                {
                    type: Schema.Types.ObjectId,
                    ref: "Packaging",
                },
            ],
            default: [],
        },

        minimumOrderQuantity: {
            type: Number,
            min: [0, "Minimum order quantity cannot be negative"],
            default: 0,
        },

        quantityUnit: {
            type: String,
            enum: ["kg", "metric-ton", "bags"],
            default: "metric-ton",
        },

        processSteps: {
            type: [processStepSchema],
            default: [],
        },

        mainImage: {
            type: imageSchema,
            default: null,
        },

        galleryImages: {
            type: [imageSchema],
            default: [],
        },

        status: {
            type: String,
            enum: ["draft", "active", "inactive"],
            default: "draft",
            lowercase: true,
            trim: true,
            index: true,
        },

        isFeatured: {
            type: Boolean,
            default: false,
            index: true,
        },

        displayOrder: {
            type: Number,
            default: 0,
            min: [0, "Display order cannot be negative"],
        },

        seo: {
            metaTitle: {
                type: String,
                trim: true,
                maxlength: 70,
                default: "",
            },

            metaDescription: {
                type: String,
                trim: true,
                maxlength: 160,
                default: "",
            },

            keywords: {
                type: [String],
                default: [],
            },
        },

        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        updatedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
    },
);

privateLabelingSchema.index({
    title: "text",
    shortDescription: "text",
    description: "text",
});

privateLabelingSchema.index({ status: 1, displayOrder: 1 });
privateLabelingSchema.index({ isFeatured: 1, status: 1 });
privateLabelingSchema.index({ packagingOptions: 1 });
privateLabelingSchema.index({ createdAt: -1 });

export const PrivateLabeling = mongoose.model(
    "PrivateLabeling",
    privateLabelingSchema,
);