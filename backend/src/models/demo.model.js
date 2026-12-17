import mongoose, { Schema } from "mongoose";

const demoSchema = new Schema(
    {
        title: {
            type: String,
            required: [true, "Title is required"],
            trim: true,
            maxlength: [150, "Title cannot exceed 150 characters"],
        },

        description: {
            type: String,
            trim: true,
            maxlength: [2000, "Description cannot exceed 2000 characters"],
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

        status: {
            type: String,
            enum: ["draft", "published", "archived"],
            default: "draft",
            lowercase: true,
            trim: true,
            index: true,
        },

        tags: {
            type: [String],
            default: [],
        },
    },
    {
        timestamps: true,
    },
);

demoSchema.index({ title: "text", description: "text" });
demoSchema.index({ createdAt: -1 });

export const Demo = mongoose.model("Demo", demoSchema);
