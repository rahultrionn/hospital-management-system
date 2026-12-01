import express from "express";
import { authMiddleware } from "../middlewares/auth.js";

import { createPatientProfile, deletePatientProfileAndAccount, getPatientByID, listAllPatients, nextAppointments, updatePatientProfile } from "../controllers/patient.controller.js";
import { validate } from "../middlewares/validation.js";
import { patientSchemas } from "../validations/patient.js";
import { auditAction } from "../middlewares/audit.js";
import { adminMiddleware } from "../middlewares/admin.js";
import { requireRole } from "../middlewares/auth.js";

const patientRouter = express.Router();

patientRouter.post("/create-profile", authMiddleware, requireRole("patient"), validate(patientSchemas.createProfile), auditAction("create-profile", "patient"), createPatientProfile);
patientRouter.put("/update-profile/:id", authMiddleware, requireRole("patient"), validate(patientSchemas.updateProfile), auditAction("update-profile", "patient"), updatePatientProfile);
patientRouter.delete("/delete", authMiddleware, requireRole("patient"), auditAction("delete-account", "patient"), deletePatientProfileAndAccount);
patientRouter.get("/patients-all", authMiddleware, adminMiddleware, validate(patientSchemas.listAll), listAllPatients);
patientRouter.get("/name/:id", authMiddleware, requireRole("doctor"), validate(patientSchemas.getById), auditAction("view-record", "patient"), getPatientByID);
patientRouter.get("/next-appointment", authMiddleware, requireRole("patient"), nextAppointments);
patientRouter.get("/:id", authMiddleware, requireRole("doctor"), validate(patientSchemas.getById), auditAction("view-record", "patient"), getPatientByID);

export default patientRouter;
