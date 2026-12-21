import mongoose, { Schema } from "mongoose";

const statusHistorySchema = new Schema(
    {
        status: {
            type: String,
            enum: [
                "new",
                "contacted",
                "qualified",
                "quoted",
                "converted",
                "closed",
                "spam",
            ],
            required: true,
        },

        changedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        note: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: "",
        },

        changedAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        _id: false,
    },
);

const enquirySchema = new Schema(
    {
        enquiryType: {
            type: String,
            enum: ["domestic", "export"],
            required: [true, "Enquiry type is required"],
            lowercase: true,
            trim: true,
            index: true,
        },

        contactName: {
            type: String,
            required: [true, "Contact name is required"],
            trim: true,
            maxlength: 150,
        },

        companyName: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },

        email: {
            type: String,
            required: [true, "Email is required"],
            lowercase: true,
            trim: true,
            maxlength: 254,
        },

        phone: {
            type: String,
            required: [true, "Phone number is required"],
            trim: true,
            maxlength: 30,
        },

        country: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        state: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        city: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "",
        },

        product: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            default: null,
            index: true,
        },

        riceVariety: {
            type: Schema.Types.ObjectId,
            ref: "RiceVariety",
            default: null,
            index: true,
        },

        quantity: {
            type: Number,
            min: [0.01, "Quantity must be greater than zero"],
            default: null,
        },

        quantityUnit: {
            type: String,
            enum: ["kg", "metric-ton"],
            default: "metric-ton",
        },

        packagingRequirements: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: "",
        },

        message: {
            type: String,
            trim: true,
            maxlength: 3000,
            default: "",
        },

        status: {
            type: String,
            enum: [
                "new",
                "contacted",
                "qualified",
                "quoted",
                "converted",
                "closed",
                "spam",
            ],
            default: "new",
            lowercase: true,
            trim: true,
            index: true,
        },

        priority: {
            type: String,
            enum: ["low", "medium", "high", "urgent"],
            default: "medium",
            lowercase: true,
            trim: true,
            index: true,
        },

        assignedTo: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true,
        },

        internalNotes: {
            type: String,
            trim: true,
            maxlength: 5000,
            default: "",
        },

        statusHistory: {
            type: [statusHistorySchema],
            default: [],
        },

        source: {
            type: String,
            enum: ["website", "admin", "other"],
            default: "website",
        },
    },
    {
        timestamps: true,
    },
);

enquirySchema.index({ email: 1, createdAt: -1 });
enquirySchema.index({ enquiryType: 1, status: 1, createdAt: -1 });
enquirySchema.index({ priority: 1, createdAt: -1 });
enquirySchema.index({
    contactName: "text",
    companyName: "text",
    email: "text",
    phone: "text",
    message: "text",
});

export const Enquiry = mongoose.model("Enquiry", enquirySchema);