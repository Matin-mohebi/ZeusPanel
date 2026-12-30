ROLE_PERMISSIONS = {
    "admin": {"dashboard:read", "users:read", "users:write", "products:read", "products:write", "orders:read", "orders:write", "reports:read", "settings:read", "settings:write"},
    "manager": {"dashboard:read", "users:read", "products:read", "products:write", "orders:read", "orders:write", "reports:read", "settings:read"},
    "viewer": {"dashboard:read", "products:read", "orders:read", "reports:read"},
}
def permissions_for(role: str) -> list[str]:
    return sorted(ROLE_PERMISSIONS.get(role, set()))
