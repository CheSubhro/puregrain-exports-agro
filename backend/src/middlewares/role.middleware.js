import { ROLE_VALUES } from "../config/roles.js";

const validRoles = new Set(ROLE_VALUES);

export const authorizeRoles = (...allowedRoles) => {
    if (!allowedRoles.length) {
        throw new Error("At least one allowed role is required");
    }

    const invalidRoles = allowedRoles.filter((role) => !validRoles.has(role));

    if (invalidRoles.length) {
        throw new Error(`Invalid roles: ${invalidRoles.join(", ")}`);
    }

    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const userRole = req.user.role?.toLowerCase();

        if (!validRoles.has(userRole)) {
            return res.status(403).json({
                success: false,
                message: "Invalid or unauthorized user role",
            });
        }

        if (!allowedRoles.includes(userRole)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission",
            });
        }

        return next();
    };
};
