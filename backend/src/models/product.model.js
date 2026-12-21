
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

const productSchema = new Schema(
    {
        name: {
            type: String,
            required: [true, "Product name is required"],
            trim: true,
            maxlength: [150, "Product name cannot exceed 150 characters"],
        },

        slug: {
            type: String,
            required: [true, "Product slug is required"],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: [160, "Product slug cannot exceed 160 characters"],
        },

        productCode: {
            type: String,
            trim: true,
            uppercase: true,
            maxlength: [50, "Product code cannot exceed 50 characters"],
            default: "",
        },

        category: {
            type: Schema.Types.ObjectId,
            ref: "Category",
            required: [true, "Product category is required"],
            index: true,
        },

        riceVariety: {
            type: Schema.Types.ObjectId,
            ref: "RiceVariety",
            default: null,
            index: true,
        },

        packagingOptions: {
            type: [
                {
                    type: Schema.Types.ObjectId,
                    ref: "Packaging",
                },
            ],
            default: [],
            index: true,
        },

        shortDescription: {
            type: String,
            trim: true,
            maxlength: [300, "Short description cannot exceed 300 characters"],
            default: "",
        },

        description: {
            type: String,
            trim: true,
            maxlength: [5000, "Description cannot exceed 5000 characters"],
            default: "",
        },

        // Main Product Image
        mainImage: {
            type: imageSchema,
            default: null,
        },

        // Additional Product Gallery Images
        galleryImages: {
            type: [imageSchema],
            default: [],
        },

        status: {
            type: String,
            enum: ["draft", "published", "archived"],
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

        tags: {
            type: [String],
            default: [],
        },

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
productSchema.index({ name: "text", description: "text", tags: "text" });
productSchema.index({ status: 1, displayOrder: 1 });
productSchema.index({ category: 1, status: 1 });
productSchema.index({ riceVariety: 1 });
productSchema.index({ packagingOptions: 1 });
productSchema.index({ isFeatured: 1, status: 1 });
productSchema.index({ createdAt: -1 });

export const Product = mongoose.model("Product", productSchema);
