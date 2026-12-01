import { Doctor } from "../models/Doctor.js";
import { User } from "../models/User.js";
import { Patient } from "../models/Patient.js";


export const updateUser = async (req, res, next) => {
  try {
    const userId = req.params.id;
    const { name, email, phone } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "user profile not found" });
    }

    // Phone number validation for India (+91) only
    const indiaRegex = /^((\+91)|0)?[6-9][0-9]{9}$/;

    if (phone && !indiaRegex.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid Indian phone number (e.g., 9876543210, +919876543210, or 09876543210)",
      });
    }

    const updateFields = {};
    if (name !== undefined) updateFields.name = name;
    if (email !== undefined) updateFields.email = email;
    if (phone !== undefined) updateFields.phone = phone;

    if (userId !== req.user.id) {
      return res
        .status(403)
        .json({ message: "You are not authorized to update this user" });
    }

    const updatedUser = await User.findByIdAndUpdate(userId, updateFields, {
      new: true,
    });

    res.status(200).json({
      message: "user updated successfully",
      user: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};


export const userProfileByEmail = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.params.email }).select("-twoFactorSecret -pendingTwoFactorSecret");
    if (!user) return res.status(404).json({ message: "User not found" });
    if (req.user.role !== "admin" && user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "You are not authorized to view this profile" });
    }

    let doctorProfile = null;
    let patientProfile = null;

    if (user.role === "doctor") {
      doctorProfile = await Doctor.findOne({ user: user._id });
    }

    if (user.role === "patient") {
      patientProfile = await Patient.findOne({ user: user._id });
    }

    res.status(200).json({
      user,
      ...(doctorProfile && { doctorProfile }),
      ...(patientProfile && { patientProfile }),
    });
  } catch (error) {
    next(error);
  }
};
