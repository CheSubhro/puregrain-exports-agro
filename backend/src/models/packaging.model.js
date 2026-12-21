import mongoose, { Schema } from "mongoose";

// Reusable Cloudinary Image Schema
const imageSchema = new Schema(
    {
        url: {
            type: String,
            required: [true, "Image URL is required"],
            trim: true,
        },

        publicId: {
            type: String,
            required: [true, "Image public ID is required"],
            trim: true,
        },
    },
    {
        _id: false,
    },
);

// Packaging Weight Schema
const weightOptionSchema = new Schema(
    {
        value: {
            type: Number,
            required: [true, "Weight value is required"],
            min: [0.01, "Weight must be greater than zero"],
        },

        unit: {
            type: String,
            enum: ["kg", "g"],
            default: "kg",
            lowercase: true,
            trim: true,
        },

        label: {
            type: String,
            trim: true,
            default: "",
        },
    },
    {
        _id: false,
    },
);

// Packaging Dimensions Schema
const dimensionsSchema = new Schema(
    {
        length: {
            type: Number,
            min: 0,
            default: null,
        },

        width: {
            type: Number,
            min: 0,
            default: null,
        },

        height: {
            type: Number,
            min: 0,
            default: null,
        },

        unit: {
            type: String,
            enum: ["cm", "inch"],
            default: "cm",
            lowercase: true,
            trim: true,
        },
    },
    {
        _id: false,
    },
);

const packagingSchema = new Schema(
    {
        // Basic Information
        name: {
            type: String,
            required: [true, "Packaging name is required"],
            trim: true,
            maxlength: [150, "Name cannot exceed 150 characters"],
        },

        slug: {
            type: String,
            required: [true, "Slug is required"],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: [160, "Slug cannot exceed 160 characters"],
        },

        packagingCode: {
            type: String,
            trim: true,
            uppercase: true,
            maxlength: [50, "Packaging code cannot exceed 50 characters"],
            default: "",
        },

        description: {
            type: String,
            trim: true,
            maxlength: [3000, "Description cannot exceed 3000 characters"],
            default: "",
        },

        // Packaging Type
        packagingType: {
            type: String,
            enum: ["bag", "pouch", "vacuum", "carton", "bulk"],
            required: [true, "Packaging type is required"],
            lowercase: true,
            trim: true,
            index: true,
        },

        // Packaging Material
        material: {
            type: String,
            enum: ["pp", "bopp", "non-woven", "jute", "paper", "plastic", "other"],
            required: [true, "Packaging material is required"],
            lowercase: true,
            trim: true,
            index: true,
        },

        customMaterial: {
            type: String,
            trim: true,
            default: "",
            maxlength: [100, "Custom material cannot exceed 100 characters"],
        },

        // Available Weight Options
        weightOptions: {
            type: [weightOptionSchema],
            default: [],
        },

        // Physical Dimensions
        dimensions: {
            type: dimensionsSchema,
            default: () => ({}),
        },

        // Printing & Branding
        isCustomizable: {
            type: Boolean,
            default: false,
            index: true,
        },

        printingOptions: {
            type: [String],
            default: [],
        },

        brandingDetails: {
            type: String,
            trim: true,
            maxlength: [1000, "Branding details cannot exceed 1000 characters"],
            default: "",
        },

        // Minimum Order Quantity
        minimumOrderQuantity: {
            type: Number,
            min: [1, "Minimum order quantity must be at least 1"],
            default: 1,
        },

        // Packaging Image
        image: {
            type: imageSchema,
            default: null,
        },

        // Additional Features
        features: {
            type: [String],
            default: [],
        },

        // Management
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

        // SEO
        seo: {
            metaTitle: {
                type: String,
                trim: true,
                maxlength: [70, "Meta title cannot exceed 70 characters"],
                default: "",
            },

            metaDescription: {
                type: String,
                trim: true,
                maxlength: [160, "Meta description cannot exceed 160 characters"],
                default: "",
            },

            keywords: {
                type: [String],
                default: [],
            },
        },

        // Audit Information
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

// Indexes
packagingSchema.index({
    name: "text",
    description: "text",
    packagingCode: "text",
});

packagingSchema.index({ status: 1, displayOrder: 1 });
packagingSchema.index({ packagingType: 1, status: 1 });
packagingSchema.index({ material: 1, status: 1 });
packagingSchema.index({ isFeatured: 1, status: 1 });
packagingSchema.index({ createdAt: -1 });

export const Packaging = mongoose.model("Packaging", packagingSchema);
