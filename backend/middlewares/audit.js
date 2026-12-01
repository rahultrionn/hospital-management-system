import { AuditLog } from "../models/AuditLog.js";

export const auditAction = (action, resource) => (req, res, next) => {
  res.once("finish", () => {
    AuditLog.create({
      actor: req.user?._id || res.locals.auditActorId || null,
      action,
      resource,
      resourceId: req.params?.id || undefined,
      method: req.method,
      path: `${req.baseUrl}${req.route?.path || "/<unmatched-route>"}`.slice(0, 300),
      statusCode: res.statusCode,
      ip: req.ip,
    }).catch((error) => console.error("Audit log write failed:", error.message));
  });
  next();
};
