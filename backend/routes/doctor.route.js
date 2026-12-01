import express from "express";
import {createDoctorProfile, deleteDoctorProfileAndAccount, getAvailableSeatsForDoctor, listAllDoctors, listDoctorsWithFilters, updateDoctorProfile } from "../controllers/doctor.controller.js";
import { authMiddleware, requireRole } from "../middlewares/auth.js";
import { validate } from "../middlewares/validation.js";
import { doctorSchemas } from "../validations/doctor.js";
import { auditAction } from "../middlewares/audit.js";

const doctorRouter = express.Router();

doctorRouter.post("/create-profile", authMiddleware, requireRole("doctor"), validate(doctorSchemas.createProfile), auditAction("create-profile", "doctor"), createDoctorProfile);
doctorRouter.put("/profile/update/:id", authMiddleware, requireRole("doctor"), validate(doctorSchemas.updateProfile), auditAction("update-profile", "doctor"), updateDoctorProfile);
doctorRouter.delete("/delete/:id", authMiddleware, requireRole("doctor"), validate(doctorSchemas.deleteProfile), auditAction("delete-profile", "doctor"), deleteDoctorProfileAndAccount);
doctorRouter.get("/doctors", validate(doctorSchemas.listAll), listAllDoctors);
doctorRouter.post("/doctors/filter", validate(doctorSchemas.filter), listDoctorsWithFilters);
doctorRouter.get("/all-seats/:id", validate(doctorSchemas.availableSeats), getAvailableSeatsForDoctor);

export default doctorRouter;
