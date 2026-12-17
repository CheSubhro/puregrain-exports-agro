import { Router } from "express";

import {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory,
    getPublicCategories,
    getPublicCategoryBySlug,
    getCategoryStats,
} from "../controllers/category.controller.js";

import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

import { ROLES } from "../config/roles.js";
import { validate } from "../utils/Validation.js";

import {
    createCategorySchema,
    updateCategorySchema,
    categoryIdSchema,
    getCategoriesQuerySchema,
    publicCategoriesQuerySchema,
    publicCategorySlugSchema,
} from "../validators/category.validator.js";

const router = Router();

// Public Website Routes
router.get("/public", validate(publicCategoriesQuerySchema), getPublicCategories);

router.get("/public/:slug", validate(publicCategorySlugSchema), getPublicCategoryBySlug);

// Admin Routes
router.use(verifyJWT);

// Get All Categories
router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(getCategoriesQuerySchema),
    getAllCategories,
);

// Get Category Statistics
router.get("/stats", authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF), getCategoryStats);

// Create Category
router.post(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.single("image"),
    validate(createCategorySchema),
    createCategory,
);

// Get Single Category
router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(categoryIdSchema),
    getCategoryById,
);

// Update Category
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.single("image"),
    validate(updateCategorySchema),
    updateCategory,
);

// Delete Category
router.delete("/:id", authorizeRoles(ROLES.ADMIN), validate(categoryIdSchema), deleteCategory);

export default router;
