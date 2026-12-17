import "dotenv/config";
import mongoose from "mongoose";

import { User } from "../models/user.model.js";
import { ROLES, ROLE_VALUES } from "../config/roles.js";

const seedAdmin = async () => {
    const {
        MONGODB_URI,
        SEED_ADMIN_FULL_NAME,
        SEED_ADMIN_EMAIL,
        SEED_ADMIN_USERNAME,
        SEED_ADMIN_PASSWORD,
    } = process.env;

    const adminRole = process.env.SEED_ADMIN_ROLE || ROLES.ADMIN;

    // Validate environment variables
    const requiredVariables = {
        MONGODB_URI,
        SEED_ADMIN_FULL_NAME,
        SEED_ADMIN_EMAIL,
        SEED_ADMIN_USERNAME,
        SEED_ADMIN_PASSWORD,
    };

    for (const [key, value] of Object.entries(requiredVariables)) {
        if (!value?.trim()) {
            throw new Error(`${key} is required in .env`);
        }
    }

    if (SEED_ADMIN_PASSWORD.length < 8) {
        throw new Error("Admin password must be at least 8 characters");
    }

    if (!ROLE_VALUES.includes(adminRole)) {
        throw new Error(`Invalid admin role: ${adminRole}`);
    }

    await mongoose.connect(MONGODB_URI);

    const email = SEED_ADMIN_EMAIL.trim().toLowerCase();
    const username = SEED_ADMIN_USERNAME.trim().toLowerCase();

    // Prevent duplicate admin creation
    const existingUser = await User.findOne({
        $or: [{ email }, { username }],
    });

    if (existingUser) {
        throw new Error("A user with this email or username already exists. No changes made.");
    }

    // Create initial admin
    const admin = await User.create({
        fullName: SEED_ADMIN_FULL_NAME.trim(),
        email,
        username,
        password: SEED_ADMIN_PASSWORD,
        role: adminRole,
        avatar: {
            url: "",
            publicId: "",
        },
        coverImage: {
            url: "",
            publicId: "",
        },
    });

    console.log("Initial admin created successfully.");
    console.log(`Username: ${admin.username}`);
    console.log(`Role: ${admin.role}`);
};

try {
    await seedAdmin();
} catch (error) {
    console.error("Admin seeding failed:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
