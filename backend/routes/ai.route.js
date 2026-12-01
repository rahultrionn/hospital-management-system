import express from "express";
import { checkSymptoms, summarizeClinicalDetails, recommendMedicines } from "../controllers/ai.controller.js";
import { authMiddleware, requireRole } from "../middlewares/auth.js";
import { validate } from "../middlewares/validation.js";
import { aiSchemas } from "../validations/ai.js";
import { perUserRateLimiter } from "../middlewares/security.js";
import { auditAction } from "../middlewares/audit.js";

const aiRouter = express.Router();

aiRouter.post("/symptom-checker", authMiddleware, requireRole("patient"), perUserRateLimiter, validate(aiSchemas.symptomCheck), auditAction("symptom-guidance", "ai"), checkSymptoms);
aiRouter.post("/clinical-summary", authMiddleware, requireRole("doctor"), perUserRateLimiter, validate(aiSchemas.clinicalSummary), auditAction("clinical-summary", "ai"), summarizeClinicalDetails);
aiRouter.post("/recommend-medicines", authMiddleware, requireRole("doctor"), perUserRateLimiter, validate(aiSchemas.medicineRecommendation), auditAction("medicine-suggestion", "ai"), recommendMedicines);

export default aiRouter;
