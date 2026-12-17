export const ROLES = Object.freeze({
    ADMIN: "admin",
    MANAGER: "manager",
    STAFF: "staff",
});

export const ROLE_VALUES = Object.freeze(Object.values(ROLES));

export const DEFAULT_ROLE = ROLES.STAFF;
