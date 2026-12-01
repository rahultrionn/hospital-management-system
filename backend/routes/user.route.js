import express from "express";
import { authMiddleware } from "../middlewares/auth.js";
import { updateUser, userProfileByEmail } from "../controllers/user.controller.js";
import { validate } from "../middlewares/validation.js";
import { userSchemas } from "../validations/user.js";
import { auditAction } from "../middlewares/audit.js";

const userRouter = express.Router();

userRouter.put("/update/:id", authMiddleware, validate(userSchemas.update), auditAction("update-profile", "user"), updateUser);
userRouter.get("/profile/:email", authMiddleware, validate(userSchemas.profileByEmail), userProfileByEmail);

export default userRouter;
