import express from "express";
import {
  getMe,
  SignInUser,
  SignUpUser,
  verifyEmail,
  resendVerificationEmail,
  RefreshToken,
  LogOutUser,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
} from "../controllers/auth.controller.js";
import { authMiddleware } from "../middlewares/auth.js";
import { validate } from "../middlewares/validation.js";
import { authSchemas } from "../validations/auth.js";
import { auditAction } from "../middlewares/audit.js";

const authRouter = express.Router();

authRouter.post("/signup", validate(authSchemas.signup), auditAction("signup", "user"), SignUpUser);
authRouter.post("/signin", validate(authSchemas.signin), auditAction("signin", "user"), SignInUser);
authRouter.post("/verify-email", validate(authSchemas.verifyEmail), verifyEmail);
authRouter.post("/resend-verification", validate(authSchemas.resendVerification), resendVerificationEmail);
authRouter.post("/refresh", RefreshToken);
authRouter.post("/logout", LogOutUser);
authRouter.get("/get-me", authMiddleware, getMe);
authRouter.post("/2fa/setup", authMiddleware, auditAction("setup-2fa", "user"), setupTwoFactor);
authRouter.post("/2fa/enable", authMiddleware, validate(authSchemas.twoFactorCode), auditAction("enable-2fa", "user"), enableTwoFactor);
authRouter.post("/2fa/disable", authMiddleware, validate(authSchemas.twoFactorCode), auditAction("disable-2fa", "user"), disableTwoFactor);

export default authRouter;
