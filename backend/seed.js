import mongoose from "mongoose";
import { hashPassword } from "./utils/passwords.js";
import dotenv from "dotenv";
import { buildMongoUri } from "./config/mongoUri.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), ".env"), override: true });

const ADMIN = {
  name: "Admin",
  email: process.env.ADMIN_EMAIL || "admin@hms.com",
  password: process.env.ADMIN_PASSWORD || "",
  role: "admin",
  emailVerified: true,
};

const userSchema = new mongoose.Schema(
  {
    name:     { type: String, required: true },
    email:    { type: String, required: true, unique: true },
    password: { type: String, required: true },
    emailVerified: { type: Boolean, default: true },
    role:     { type: String, enum: ["patient", "doctor", "admin"], default: "patient" },
    phone:    { type: String, default: "" },
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model("User", userSchema);

const seed = async () => {
  try {
    if (ADMIN.password.length < 12) throw new Error("Set an ADMIN_PASSWORD of at least 12 characters before creating the admin account");
    await mongoose.connect(buildMongoUri(), { bufferCommands: false });
    console.log("MongoDB connected");

    const existing = await User.findOne({ email: ADMIN.email });

    if (existing) {
      if (existing.phone === "03000000000") {
        existing.phone = "";
        await existing.save();
        console.log("Removed a legacy non-Indian placeholder admin phone number.");
      }
      if (existing.role !== "admin") {
        existing.role = "admin";
        await existing.save();
        console.log(`Existing user "${ADMIN.email}" promoted to admin.`);
      } else {
        console.log(`ℹ Admin user "${ADMIN.email}" already exists. Nothing to do.`);
      }
    } else {
      const hashedPassword = await hashPassword(ADMIN.password);
      await User.create({ ...ADMIN, password: hashedPassword });
      console.log(`  Admin user created successfully!`);
      console.log(`   Email   : ${ADMIN.email}`);
    }

    await mongoose.disconnect();
    console.log(" Disconnected. Done.");
    process.exit(0);
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exit(1);
  }
};

seed();
