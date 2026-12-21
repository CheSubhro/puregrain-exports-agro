import mongoose, { Schema } from "mongoose";

const riceVarietySchema = new Schema(
    {
        name: {
            type: String,
            required: [true, "Rice variety name is required"],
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

        varietyCode: {
            type: String,
            trim: true,
            uppercase: true,
            maxlength: [50, "Variety code cannot exceed 50 characters"],
            default: "",
        },

        riceType: {
            type: String,
            enum: ["basmati", "non-basmati", "specialty"],
            required: [true, "Rice type is required"],
            lowercase: true,
            trim: true,
            index: true,
        },

        description: {
            type: String,
            trim: true,
            maxlength: [3000, "Description cannot exceed 3000 characters"],
            default: "",
        },

        origin: {
            region: {
                type: String,
                trim: true,
                default: "",
            },

            country: {
                type: String,
                trim: true,
                default: "India",
            },
        },

        specifications: {
            grainLength: {
                type: Number,
                min: [0, "Grain length cannot be negative"],
                default: null,
            },

            averageGrainLength: {
                type: Number,
                min: [0, "Average grain length cannot be negative"],
                default: null,
            },

            brokenPercentage: {
                type: Number,
                min: 0,
                max: 100,
                default: null,
            },

            moisture: {
                type: Number,
                min: 0,
                max: 100,
                default: null,
            },

            foreignMatter: {
                type: Number,
                min: 0,
                max: 100,
                default: null,
            },

            damagedGrains: {
                type: Number,
                min: 0,
                max: 100,
                default: null,
            },

            discolouredGrains: {
                type: Number,
                min: 0,
                max: 100,
                default: null,
            },

            admixture: {
                type: Number,
                min: 0,
                max: 100,
                default: null,
            },
        },

        processingTypes: {
            type: [
                {
                    type: String,
                    enum: ["raw", "steam", "white-sella", "golden-sella", "parboiled"],
                },
            ],
            default: [],
        },

        cropYear: {
            type: String,
            trim: true,
            default: "",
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

riceVarietySchema.index({
    name: "text",
    description: "text",
    varietyCode: "text",
});

riceVarietySchema.index({ status: 1, displayOrder: 1 });
riceVarietySchema.index({ riceType: 1, status: 1 });
riceVarietySchema.index({ isFeatured: 1, status: 1 });
riceVarietySchema.index({ createdAt: -1 });

export const RiceVariety = mongoose.model("RiceVariety", riceVarietySchema);
