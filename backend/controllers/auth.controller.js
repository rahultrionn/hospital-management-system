import { User } from "../models/User.js";
import { generateAccessToken, generateRefreshToken } from "../utils/token.js";
import { createHash, randomBytes } from "node:crypto";
import { hashPassword, verifyPassword, verifyUnknownPassword } from "../utils/passwords.js";
import { isEmailConfigured, sendEmail } from "../utils/sendEmail.js";
import { Patient } from "../models/Patient.js";
import { Doctor } from "../models/Doctor.js";
import jwt from "jsonwebtoken";
import { decryptTotpSecret, encryptTotpSecret, generateTotpSecret, verifyTotp } from "../utils/totp.js";
import { isIndianPhoneNumber } from "../utils/indianPhone.js";

const verificationTokenHash = (token) => createHash("sha256").update(token).digest("hex");
const verificationMessage = "If this email can be registered, a verification link will be sent. Check your inbox.";

const sendVerificationEmail = async (user, token) => {
  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
  const link = `${frontendUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to: user.email,
    subject: "Verify your Hospital Management System account",
    html: `<p>Confirm your email address to activate your account.</p><p><a href="${link}">Verify email</a></p><p>This link expires in 24 hours. If you did not create this account, you can ignore this message.</p>`,
  });
};


export const SignUpUser = async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword, role, phone } = req.body;
    if (!name || !email || !password || !confirmPassword || !phone) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords does not match",
      });
    }

    if (!isIndianPhoneNumber(phone)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid Indian phone number (e.g., 9876543210, +919876543210, or 09876543210)",
      });
    }

    if (!isEmailConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Email verification is not configured. Set EMAIL_USER and EMAIL_PASSWORD before creating accounts.",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      // Similar password-hashing work helps reduce timing-based account discovery.
      await hashPassword(password);
      return res.status(202).json({ success: true, message: verificationMessage });
    }

    const rawVerificationToken = randomBytes(32).toString("hex");
    const hashedPassword = await hashPassword(password);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      emailVerified: false,
      emailVerificationToken: verificationTokenHash(rawVerificationToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      role,
      phone: req.body.phone || "",
    });
    res.locals.auditActorId = user._id;

    sendVerificationEmail(user, rawVerificationToken)
      .catch((emailError) => console.error("Signup verification email could not be sent:", emailError.message));

    return res.status(202).json({ success: true, message: verificationMessage });
  } catch (error) {
    next(error);
  }
};


export const SignInUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password || email.length <= 0) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    const user = await User.findOne({ email }).select("+password +twoFactorSecret");
    if (!user) {
      await verifyUnknownPassword(password);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordCheck = await verifyPassword(password, user.password);
    if (!passwordCheck.valid || !user.emailVerified) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }
    if (passwordCheck.upgradedHash) {
      user.password = passwordCheck.upgradedHash;
      await user.save();
    }

    if (user.twoFactorEnabled && !verifyTotp(decryptTotpSecret(user.twoFactorSecret), req.body.totpCode)) {
      return res.status(401).json({
        success: false,
        message: "A valid authenticator code is required",
        code: "TOTP_REQUIRED",
      });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true" || (process.env.COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production"),
      sameSite: (process.env.COOKIE_SAME_SITE || "strict").toLowerCase(),
      maxAge: 7 * 24 * 60 * 60 * 1000 
    });

    let hasProfile = false;
    let isApproved = false;
    if (user.role === "patient") {
      const profile = await Patient.findOne({ user: user._id });
      hasProfile = !!profile;
    } else if (user.role === "doctor") {
      const profile = await Doctor.findOne({ user: user._id });
      hasProfile = !!profile;
      if (profile) {
        isApproved = profile.isApproved;
      }
    }

    const userResponse = {
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
    };
    res.locals.auditActorId = user._id;

    if (user.role === "patient" || user.role === "doctor") {
      userResponse.hasProfile = hasProfile;
    }

    if (user.role === "doctor") {
      userResponse.isApproved = isApproved;
    }

    return res.status(200).json({
      success: true,
      message: "User signin successfully",
      user: userResponse,
      token: accessToken,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (req, res, next) => {
  try {
    const tokenHash = verificationTokenHash(req.body.token);
    const user = await User.findOne({
      emailVerificationToken: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    }).select("+emailVerificationToken +emailVerificationExpires");
    if (!user) {
      return res.status(400).json({ success: false, message: "Verification link is invalid or expired" });
    }

    user.emailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();
    return res.status(200).json({ success: true, message: "Email verified. You can now sign in." });
  } catch (error) {
    next(error);
  }
};

export const resendVerificationEmail = async (req, res, next) => {
  try {
    if (!isEmailConfigured()) {
      return res.status(503).json({ success: false, message: "Email verification is not configured yet." });
    }

    await hashPassword("verification-request-normalization");
    const user = await User.findOne({ email: req.body.email });
    if (user && !user.emailVerified) {
      const rawToken = randomBytes(32).toString("hex");
      user.emailVerificationToken = verificationTokenHash(rawToken);
      user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await user.save();
      try {
        await sendVerificationEmail(user, rawToken);
      } catch (emailError) {
        console.error("Resend verification email could not be sent:", emailError.message);
        return res.status(503).json({
          success: false,
          message: "Verification email could not be sent. Check the backend email settings and try again.",
        });
      }
    }

    return res.status(202).json({
      success: true,
      message: "If this account needs verification, a new link will be sent.",
    });
  } catch (error) {
    next(error);
  }
};

export const setupTwoFactor = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("+pendingTwoFactorSecret");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (user.twoFactorEnabled) {
      return res.status(409).json({ success: false, message: "Two-factor authentication is already enabled" });
    }

    const secret = generateTotpSecret();
    user.pendingTwoFactorSecret = encryptTotpSecret(secret);
    await user.save();
    const label = encodeURIComponent(`Hospital Management System:${user.email}`);
    const issuer = encodeURIComponent("Hospital Management System");
    return res.status(200).json({
      success: true,
      secret,
      otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`,
    });
  } catch (error) {
    next(error);
  }
};

export const enableTwoFactor = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("+pendingTwoFactorSecret");
    if (!user?.pendingTwoFactorSecret) {
      return res.status(400).json({ success: false, message: "Start two-factor setup first" });
    }
    if (!verifyTotp(decryptTotpSecret(user.pendingTwoFactorSecret), req.body.code)) {
      return res.status(400).json({ success: false, message: "Authenticator code is invalid" });
    }
    user.twoFactorSecret = user.pendingTwoFactorSecret;
    user.pendingTwoFactorSecret = undefined;
    user.twoFactorEnabled = true;
    await user.save();
    return res.status(200).json({ success: true, message: "Two-factor authentication enabled" });
  } catch (error) {
    next(error);
  }
};

export const disableTwoFactor = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("+twoFactorSecret");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (!user.twoFactorEnabled || !verifyTotp(decryptTotpSecret(user.twoFactorSecret), req.body.code)) {
      return res.status(400).json({ success: false, message: "Authenticator code is invalid" });
    }
    user.twoFactorEnabled = false;
    user.twoFactorSecret = undefined;
    await user.save();
    return res.status(200).json({ success: true, message: "Two-factor authentication disabled" });
  } catch (error) {
    next(error);
  }
};


export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    let hasProfile = false;
    let isApproved = false;

    if (user.role === "patient") {
      const profile = await Patient.findOne({ user: user._id });
      hasProfile = !!profile;
    } else if (user.role === "doctor") {
      const profile = await Doctor.findOne({ user: user._id });
      hasProfile = !!profile;
      if (profile) {
        isApproved = profile.isApproved;
      }
    }

    res.status(200).json({
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
        hasProfile,
        ...(user.role === "doctor" && { isApproved }),
      },
    });
  } catch (error) {
    next(error);
  }
};


export const RefreshToken = async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ success: false, message: "No refresh token provided" });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid refresh token: user not found" });
    }

    const accessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true" || (process.env.COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production"),
      sameSite: (process.env.COOKIE_SAME_SITE || "strict").toLowerCase(),
      maxAge: 7 * 24 * 60 * 60 * 1000 
    });

    return res.status(200).json({
      success: true,
      token: accessToken,
    });
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired refresh token" });
  }
};


export const LogOutUser = async (req, res, next) => {
  try {
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true" || (process.env.COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production"),
      sameSite: (process.env.COOKIE_SAME_SITE || "strict").toLowerCase()
    });
    return res.status(200).json({
      success: true,
      message: "Logged out successfully"
    });
  } catch (error) {
    next(error);
  }
};
