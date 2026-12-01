import dotenv from "dotenv";
import mongoose from "mongoose";
import { hashPassword } from "./utils/passwords.js";
import { buildMongoUri } from "./config/mongoUri.js";
import { User } from "./models/User.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), ".env"), override: true });

const resetAdminPassword = async () => {
  if (!process.env.ADMIN_PASSWORD) {
    throw new Error("ADMIN_PASSWORD is missing from backend/.env");
  }
  if (process.env.ADMIN_PASSWORD.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters");
  }

  await mongoose.connect(buildMongoUri(), { bufferCommands: false });
  const email = process.env.ADMIN_EMAIL || "admin@hms.com";
  const admin = await User.findOne({ email });
  if (!admin) throw new Error(`Admin account ${email} was not found`);
  if (admin.role !== "admin") throw new Error(`${email} is not an admin account`);

  admin.password = await hashPassword(process.env.ADMIN_PASSWORD);
  await admin.save();
  console.log(`Admin password updated for ${email}`);
};

try {
  await resetAdminPassword();
} catch (error) {
  console.error("Admin password reset failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
