import "./dns-setup.js";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { hashPassword } from "../utils/passwords.js";
import { buildMongoUri } from "./mongoUri.js";

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

export const dbConnection = async () => {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose.connect(buildMongoUri(), {
      bufferCommands: false,
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    console.error("MongoDB connection FAILED:", error);
    throw error;
  }

  console.log(`MongoDB connected!! Host: ${cached.conn.connection.host}`);

  
  try {
    const adminEmail = process.env.ADMIN_EMAIL || "admin@hms.com";
    const existingAdmin = await User.findOne({ email: adminEmail });
    if (!existingAdmin) {
      const adminPassword = process.env.ADMIN_PASSWORD || "";
      if (adminPassword.length < 12) throw new Error("Set an ADMIN_PASSWORD of at least 12 characters before creating the admin account");
      const hashedPassword = await hashPassword(adminPassword);
      await User.create({
        name: "Admin",
        email: adminEmail,
        password: hashedPassword,
        role: "admin",
        emailVerified: true,
      });
      console.log(`Auto-seeded default Admin account: ${adminEmail}`);
    } else if (existingAdmin.phone === "03000000000") {
      existingAdmin.phone = "";
      await existingAdmin.save();
      console.log("Removed a legacy non-Indian placeholder admin phone number.");
    } else {
      console.log(`Admin account ${adminEmail} verified.`);
    }
  } catch (seedErr) {
    console.error("Auto-seeding admin failed:", seedErr.message);
  }

  return cached.conn;
};
