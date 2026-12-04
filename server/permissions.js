const ROLE_PERMISSIONS = {
  administrator: ['dashboard:view','inventory:view','inventory:manage','stock:record','suppliers:manage','orders:manage','transactions:view','reports:view','users:manage','settings:manage'],
  warehouse_manager: ['dashboard:view','inventory:view','inventory:manage','stock:record','suppliers:manage','orders:manage','transactions:view','reports:view'],
  warehouse_staff: ['dashboard:view','inventory:view','stock:record','transactions:view'],
  viewer: ['dashboard:view','inventory:view','transactions:view','reports:view']
};
function hasPermission(user, permission) {
  return Boolean(user && ROLE_PERMISSIONS[user.role]?.includes(permission));
}
function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    if (!hasPermission(req.user, permission)) return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    next();
  };
}
module.exports = { ROLE_PERMISSIONS, hasPermission, requirePermission };
