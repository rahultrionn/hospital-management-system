import express from "express";
import { allAppointmentsForAdmin, allDoctors, allPatients, approveDoctor, editProfile, fullList, getNotApprovedDoctors, listAuditLogs, notApproveDoctor, updateDoctorLeaveDates } from "../controllers/admin.controller.js";
import { adminMiddleware } from "../middlewares/admin.js";
import { authMiddleware } from "../middlewares/auth.js";
import { validate } from "../middlewares/validation.js";
import { adminSchemas } from "../validations/admin.js";
import { auditAction } from "../middlewares/audit.js";

const adminRouter = express.Router();

adminRouter.put("/doctors/:id/approve", authMiddleware, adminMiddleware, validate(adminSchemas.approveDoctor), auditAction("approve-doctor", "doctor"), approveDoctor);
adminRouter.put("/doctors/:id/cancel", authMiddleware, adminMiddleware, validate(adminSchemas.notApproveDoctor), auditAction("reject-doctor", "doctor"), notApproveDoctor);
adminRouter.put("/doctors/:id/leave-dates", authMiddleware, adminMiddleware, validate(adminSchemas.updateDoctorLeaveDates), auditAction("update-leave-dates", "doctor"), updateDoctorLeaveDates);
adminRouter.get("/doctors/not-approved", authMiddleware, adminMiddleware, getNotApprovedDoctors);
adminRouter.get("/full-list", authMiddleware, adminMiddleware, validate(adminSchemas.fullList), auditAction("view-full-list", "admin"), fullList);
adminRouter.get("/audit-logs", authMiddleware, adminMiddleware, validate(adminSchemas.auditLogs), listAuditLogs);
adminRouter.get("/appointments", authMiddleware, adminMiddleware, auditAction("view-appointments", "admin"), allAppointmentsForAdmin);
adminRouter.get("/doctors", authMiddleware, adminMiddleware, auditAction("view-doctors", "admin"), allDoctors);
adminRouter.get("/patients", authMiddleware, adminMiddleware, auditAction("view-patients", "admin"), allPatients);
adminRouter.put("/edit-profile", authMiddleware, adminMiddleware, validate(adminSchemas.editProfile), auditAction("update-profile", "admin"), editProfile);

export default adminRouter;
