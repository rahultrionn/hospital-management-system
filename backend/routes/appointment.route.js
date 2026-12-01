import express from "express";
import { authMiddleware, requireRole } from "../middlewares/auth.js";
import { validate } from "../middlewares/validation.js";
import { appointmentSchemas } from "../validations/appointment.js";
import {
  approveAppointment,
  bookAppointment,
  cancelAppointment,
  completeAppointment,
  deleteAppointment,
  getAllAppointments,
  getDoctorPatients,
  getPatientAppointments,
  getTodaysAppointments,
  getTodaysRevenueEstimate,
  getUpcomingWeekAppointments,
  revenueForThisWeek,
  updateAppointment,
  prescribeMedicines,
  downloadPrescriptionPdf,
} from "../controllers/appointment.controller.js";
import { auditAction } from "../middlewares/audit.js";
import { perUserRateLimiter } from "../middlewares/security.js";

const appointmentRouter = express.Router();

appointmentRouter.post("/book/:id", authMiddleware, requireRole("patient"), perUserRateLimiter, validate(appointmentSchemas.book), auditAction("book", "appointment"), bookAppointment);
appointmentRouter.put("/update/:id", authMiddleware, requireRole("patient"), validate(appointmentSchemas.update), auditAction("reschedule", "appointment"), updateAppointment);
appointmentRouter.delete("/delete/:id", authMiddleware, requireRole("patient"), validate(appointmentSchemas.cancel), auditAction("delete", "appointment"), deleteAppointment);
appointmentRouter.get(
  "/appointments/all/:id",
  authMiddleware,
  validate(appointmentSchemas.getAll),
  auditAction("view-appointments", "appointment"),
  getAllAppointments
);
appointmentRouter.get(
  "/appointment/:id/approve",
  authMiddleware,
  requireRole("doctor", "admin"),
  validate(appointmentSchemas.approve), auditAction("approve", "appointment"), approveAppointment
);
appointmentRouter.put(
  "/appointment/:id/cancel",
  authMiddleware,
  validate(appointmentSchemas.cancel), auditAction("cancel", "appointment"), cancelAppointment
);
appointmentRouter.put(
  "/appointment/:id/complete",
  authMiddleware,
  requireRole("doctor", "admin"),
  validate(appointmentSchemas.complete), auditAction("complete", "appointment"), completeAppointment
);
appointmentRouter.put(
  "/appointment/:id/prescribe",
  authMiddleware,
  requireRole("doctor"),
  validate(appointmentSchemas.prescribe), auditAction("prescribe", "appointment"), prescribeMedicines
);
appointmentRouter.get("/appointment/:id/prescription.pdf", authMiddleware, validate(appointmentSchemas.approve), auditAction("download-prescription", "appointment"), downloadPrescriptionPdf);
appointmentRouter.get(
  "/appointments/today",
  authMiddleware,
  validate(appointmentSchemas.todays), getTodaysAppointments
);
appointmentRouter.get(
  "/appointments/coming-week",
  authMiddleware,
  validate(appointmentSchemas.comingWeek), getUpcomingWeekAppointments
);
appointmentRouter.get(
  "/today-revenue",
  authMiddleware,
  getTodaysRevenueEstimate
);
appointmentRouter.get("/week-revenue", authMiddleware, revenueForThisWeek);
appointmentRouter.get("/all-patients", authMiddleware, auditAction("view-patient-list", "patient"), getDoctorPatients);
appointmentRouter.get(
  "/all-appointments/:id",
  authMiddleware,
  validate(appointmentSchemas.getAll), auditAction("view-appointments", "appointment"), getPatientAppointments
);

export default appointmentRouter;
