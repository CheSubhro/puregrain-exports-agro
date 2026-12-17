
import mongoose, { Schema } from "mongoose";

const categorySchema = new Schema(
    {
        name: {
            type: String,
            required: [true, "Category name is required"],
            trim: true,
            maxlength: [100, "Category name cannot exceed 100 characters"],
        },

        slug: {
            type: String,
            required: [true, "Category slug is required"],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: [120, "Category slug cannot exceed 120 characters"],
        },

        description: {
            type: String,
            trim: true,
            maxlength: [2000, "Description cannot exceed 2000 characters"],
            default: "",
        },

        shortDescription: {
            type: String,
            trim: true,
            maxlength: [300, "Short description cannot exceed 300 characters"],
            default: "",
        },

        image: {
            url: {
                type: String,
                default: "",
            },
            publicId: {
                type: String,
                default: "",
            },
        },

        parentCategory: {
            type: Schema.Types.ObjectId,
            ref: "Category",
            default: null,
            index: true,
        },

        displayOrder: {
            type: Number,
            default: 0,
            min: [0, "Display order cannot be negative"],
        },

        isFeatured: {
            type: Boolean,
            default: false,
            index: true,
        },

        status: {
            type: String,
            enum: ["draft", "active", "inactive"],
            default: "draft",
            lowercase: true,
            trim: true,
            index: true,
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
categorySchema.index({ name: "text", description: "text" });
categorySchema.index({ status: 1, displayOrder: 1 });
categorySchema.index({ parentCategory: 1, status: 1 });
categorySchema.index({ createdAt: -1 });

export const Category = mongoose.model("Category", categorySchema);
