import moment from "moment";
import { Doctor } from "../models/Doctor.js";
import { Patient } from "../models/Patient.js";
import { Appointment } from "../models/Appointment.js";
import { sendEmail } from "../utils/sendEmail.js";
import { createPrescriptionPdf } from "../utils/prescriptionPdf.js";
import {
  resolveAppointmentInterval,
  getRemainingSeatsForInterval,
} from "../utils/appointmentSlots.js";
import mongoose from "mongoose";

const isAssignedDoctor = async (appointment, user) => {
  if (user.role === "admin") return true;
  const doctor = await Doctor.findOne({ user: user._id }).select("_id");
  if (!doctor) return false;
  const appointmentDoctorId = appointment.doctor?._id?.toString?.() || appointment.doctor?.toString();
  return appointmentDoctorId === doctor._id.toString();
};

const isAppointmentPatient = (appointment, user) =>
  appointment.patient?.user?.toString?.() === user._id.toString() ||
  appointment.patient?.user?._id?.toString?.() === user._id.toString();

const withDoctorBookingLock = async (doctorId, operation) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const doctor = await Doctor.findByIdAndUpdate(
        doctorId,
        { $inc: { bookingLockVersion: 1 } },
        { new: true, session }
      );
      if (!doctor) {
        const error = new Error("Doctor not found");
        error.statusCode = 404;
        throw error;
      }
      result = await operation(doctor, session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};


export const bookAppointment = async (req, res, next) => {
  try {
    const doctorId = req.params.id;
    const { date, reason, slotId, startTime, endTime } = req.body;
    const userId = req.user._id;

    const patient = await Patient.findOne({ user: userId });
    if (!patient) {
      return res.status(404).json({ message: "Patient profile not found" });
    }

    if (!doctorId || !date || !slotId) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const selectedDate = moment(date, "YYYY-MM-DD", true);
    if (!selectedDate.isValid()) {
      return res.status(400).json({ message: "Invalid date format" });
    }

    const today = moment().startOf("day");
    if (selectedDate.isBefore(today)) {
      return res
        .status(400)
        .json({ message: "Cannot book appointment for past dates" });
    }

    const dayOfWeek = selectedDate.format("dddd");
    const dateForDB = selectedDate.clone().startOf("day");
    const newAppointmentId = await withDoctorBookingLock(
      doctorId,
      async (doctor, session) => {
        if (!doctor.isApproved) {
          const error = new Error("Doctor not found");
          error.statusCode = 404;
          throw error;
        }
        if (doctor.leaveDates?.includes(dateForDB.format("YYYY-MM-DD"))) {
          const error = new Error("Doctor is on leave on this date");
          error.statusCode = 400;
          throw error;
        }
        if (doctor.daysOff.includes(dayOfWeek)) {
          const error = new Error("Doctor is off on this day");
          error.statusCode = 400;
          throw error;
        }

        const selectedSlot = doctor.availability.find(
          (slot) => slot._id.toString() === slotId
        );
        if (!selectedSlot) {
          const error = new Error(
            "Invalid slot selected. Slot does not belong to this doctor."
          );
          error.statusCode = 400;
          throw error;
        }
        if (selectedSlot.day.toLowerCase() !== dayOfWeek.toLowerCase()) {
          const error = new Error(
            `Invalid slot selected. Slot belongs to ${selectedSlot.day}, but you selected ${dayOfWeek}.`
          );
          error.statusCode = 400;
          throw error;
        }

        const appointmentTime = resolveAppointmentInterval(
          selectedSlot,
          startTime,
          endTime
        );
        if (!appointmentTime) {
          const error = new Error(
            "Please select a valid 1-hour appointment within the doctor's working hours."
          );
          error.statusCode = 400;
          throw error;
        }

        const activeAppointments = await Appointment.find({
          doctor: doctorId,
          date: dateForDB.toDate(),
          status: { $in: ["pending", "confirmed"] },
        })
          .select("startTime endTime")
          .session(session);

        if (
          getRemainingSeatsForInterval(
            selectedSlot,
            activeAppointments,
            appointmentTime
          ) <= 0
        ) {
          const error = new Error(
            "This appointment time is fully booked. Please choose another time."
          );
          error.statusCode = 409;
          throw error;
        }

        const [createdAppointment] = await Appointment.create(
          [{
            doctor: doctorId,
            patient: patient._id,
            date: dateForDB.toDate(),
            reason,
            status: "pending",
            startTime: appointmentTime.startTime,
            endTime: appointmentTime.endTime,
          }],
          { session }
        );
        return createdAppointment._id;
      }
    );

    const newAppointment = await Appointment.findById(newAppointmentId)
      .populate({
        path: "doctor",
        select: "specialization",
        populate: { path: "user", select: "name email" },
      })
      .populate({
        path: "patient",
        populate: { path: "user", select: "name email phone" },
      });

    const patientUser = newAppointment.patient?.user;
    const doctorUser = newAppointment.doctor?.user;

    if (patientUser?.email && doctorUser?.name) {
      sendEmail({
        to: patientUser.email,
        subject: "Your Appointment Request is Pending",
        html: `
          <h2>Hello ${patientUser.name},</h2>
          <p>Your appointment request has been received and is <b>waiting for doctor's approval</b>.</p>
          <p><b>Doctor:</b> Dr. ${doctorUser.name} (${
          newAppointment.doctor.specialization
        })</p>
          <p><b>Date:</b> ${newAppointment.date.toDateString()}</p>
          <p><b>Time:</b> ${newAppointment.startTime} - ${
          newAppointment.endTime
        }</p>
          <p>We will notify you once the doctor confirms your appointment.</p>
          <p>Regards,<br/>Healthcare Platform Team</p>
        `,
      }).catch((err) => console.error("Error sending appointment email:", err));
    }

    res.status(201).json({
      success: true,
      message:
        "Appointment booked successfully, waiting for doctor's confirmation",
      appointment: newAppointment,
    });
  } catch (error) {
    next(error);
  }
};


export const updateAppointment = async (req, res, next) => {
  try {
    const appointmentId = req.params.id;
    const { newDate, slotId, startTime, endTime, reason } = req.body;

    const appointment = await Appointment.findById(appointmentId).populate(
      "patient"
    );

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    if (!newDate || !slotId) {
      return res.status(400).json({ message: "A new date and slot are required" });
    }

    if (
      !appointment.patient ||
      appointment.patient.user.toString() !== req.user._id.toString()
    ) {
      return res
        .status(403)
        .json({ message: "You are not authorized to update this appointment" });
    }

    if (appointment.status !== "pending") {
      return res
        .status(400)
        .json({ message: "Only pending appointments can be updated" });
    }

    const selectedDate = moment(newDate, "YYYY-MM-DD", true).startOf("day");
    const today = moment().startOf("day");
    if (!selectedDate.isValid()) {
      return res.status(400).json({ message: "Invalid date format" });
    }
    if (selectedDate.isBefore(today)) {
      return res
        .status(400)
        .json({ message: "Cannot update appointment for past dates" });
    }
    const dayOfWeek = selectedDate.format("dddd");

    await withDoctorBookingLock(appointment.doctor, async (doctor, session) => {
      if (!doctor.isApproved) {
        const error = new Error("Doctor not found");
        error.statusCode = 404;
        throw error;
      }
      if (doctor.leaveDates?.includes(selectedDate.format("YYYY-MM-DD"))) {
        const error = new Error("Doctor is on leave on this date");
        error.statusCode = 400;
        throw error;
      }
      if (doctor.daysOff.includes(dayOfWeek)) {
        const error = new Error("Doctor is off on this day");
        error.statusCode = 400;
        throw error;
      }

      const selectedSlot = doctor.availability.find(
        (slot) => slot._id.toString() === slotId && slot.day === dayOfWeek
      );
      if (!selectedSlot) {
        const error = new Error(
          `Invalid slot selected. Doctor not available on ${dayOfWeek} with this slot`
        );
        error.statusCode = 400;
        throw error;
      }

      const appointmentTime = resolveAppointmentInterval(
        selectedSlot,
        startTime,
        endTime
      );
      if (!appointmentTime) {
        const error = new Error(
          "Please select a valid 1-hour appointment within the doctor's working hours."
        );
        error.statusCode = 400;
        throw error;
      }

      const activeAppointments = await Appointment.find({
        doctor: appointment.doctor,
        date: selectedDate.toDate(),
        _id: { $ne: appointment._id },
        status: { $in: ["pending", "confirmed"] },
      })
        .select("startTime endTime")
        .session(session);
      if (
        getRemainingSeatsForInterval(
          selectedSlot,
          activeAppointments,
          appointmentTime
        ) <= 0
      ) {
        const error = new Error(
          "This appointment time is fully booked. Please choose another time."
        );
        error.statusCode = 409;
        throw error;
      }

      const appointmentToUpdate = await Appointment.findById(appointmentId)
        .session(session);
      if (
        !appointmentToUpdate ||
        appointmentToUpdate.status !== "pending" ||
        appointmentToUpdate.patient.toString() !== appointment.patient._id.toString()
      ) {
        const error = new Error("Appointment is no longer available to update");
        error.statusCode = 409;
        throw error;
      }
      if (reason) {
        appointmentToUpdate.reason = reason;
      }
      appointmentToUpdate.date = selectedDate.toDate();
      appointmentToUpdate.startTime = appointmentTime.startTime;
      appointmentToUpdate.endTime = appointmentTime.endTime;
      await appointmentToUpdate.save({ session });
    });

    const updatedAppointment = await Appointment.findById(appointmentId).populate(
      "patient"
    );

    res.status(200).json({
      success: true,
      message: "Appointment updated successfully",
      appointment: updatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};


export const deleteAppointment = async (req, res, next) => {
  try {
    const appointmentId = req.params.id;

    const appointment = await Appointment.findById(appointmentId).populate(
      "patient"
    );
    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    if (
      !appointment.patient ||
      appointment.patient.user.toString() !== req.user._id.toString()
    ) {
      return res
        .status(403)
        .json({ message: "You are not authorized to update this appointment" });
    }

    if (appointment.status !== "pending") {
      return res
        .status(400)
        .json({ message: "Only pending appointments can be deleted" });
    }

    await appointment.deleteOne();

    res
      .status(200)
      .json({ success: true, message: "Appointment deleted successfully" });
  } catch (error) {
    next(error);
  }
};


export const getAllAppointments = async (req, res, next) => {
  try {
    const doctorID = req.params.id;
    const { status, allDates } = req.query;
    if (!doctorID) {
      return res.status(400).json({ message: "Doctor ID is required" });
    }

    if (!mongoose.Types.ObjectId.isValid(doctorID)) {
      return res.status(400).json({ message: "Invalid doctor ID format" });
    }

    const doctor = await Doctor.findById(doctorID);
    if (!doctor) {
      return res.status(400).json({ message: "Doctor not found" });
    }
    if (req.user.role !== "admin" && doctor.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You are not authorized to view these appointments" });
    }

    const query = { doctor: doctorID };
    if (status && status !== "all") {
      query.status = status;
    }

    if (allDates !== "true") {
      const startOfToday = moment().startOf("day").toDate();
      query.date = { $gte: startOfToday };
    }

    const appointments = await Appointment.find(query)
      .populate({
        path: "patient",
        populate: { path: "user", select: "name email phone" },
      })
      .populate({
        path: "doctor",
        populate: { path: "user", select: "name email" },
      })
      .sort({ date: 1 });

    res.status(200).json({
      success: true,
      message: `${query?.status || "all"} appintments fetched succeessful`,
      appointments,
    });
  } catch (error) {
    next(error);
  }
};


export const approveAppointment = async (req, res, next) => {
  try {
    const appointmentId = req.params.id;
    const appointment = await Appointment.findById(appointmentId)
      .populate({
        path: "patient",
        populate: { path: "user", select: "name email" },
      })
      .populate({
        path: "doctor",
        populate: { path: "user", select: "name email" },
      });

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    if (!(await isAssignedDoctor(appointment, req.user))) {
      return res.status(403).json({ message: "Only the assigned doctor can approve this appointment" });
    }
    if (appointment.status === "confirmed" || appointment.status === "completed") {
      return res.status(400).json({ message: "This appointment cannot be approved in its current status" });
    }

    appointment.status = "confirmed";
    await appointment.save();

    sendEmail({
      to: appointment.patient.user.email,
      subject: "Your Appointment is Confirmed",
      html: `
    <h2>Hello ${appointment.patient.user.name},</h2>
    <p>Your appointment with Dr. ${
      appointment.doctor.user.name
    } has been <b>confirmed</b>.</p>
    <p><b>Date:</b> ${appointment.date.toDateString()}</p>
    <p><b>Time:</b> ${appointment.startTime} - ${appointment.endTime}</p>
    <p>Please make sure to arrive on time.</p>
    <p>Regards,<br/>Healthcare Platform Team</p>
  `,
    })
      .then(() => {
        console.log("Confirmation email sent successfully");
      })
      .catch((err) => {
        console.error("Failed to send confirmation email:", err);
      });

    res
      .status(200)
      .json({ message: "Appointment approved successfully", appointment });
  } catch (error) {
    next(error);
  }
};


export const cancelAppointment = async (req, res, next) => {
  try {
    const appointmentId = req.params.id;
    const appointment = await Appointment.findById(appointmentId)
      .populate({
        path: "patient",
        populate: { path: "user", select: "name email" },
      })
      .populate({
        path: "doctor",
        populate: { path: "user", select: "name email" },
      });

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }
    if (req.user.role !== "admin" && !(await isAssignedDoctor(appointment, req.user)) && !isAppointmentPatient(appointment, req.user)) {
      return res.status(403).json({ message: "You are not authorized to cancel this appointment" });
    }
    if (appointment.status === "cancelled") {
      return res
        .status(400)
        .json({ message: "Appointment is already cancelled" });
    }
    if (appointment.status === "completed") {
      return res.status(400).json({ message: "A completed appointment cannot be cancelled" });
    }
    appointment.status = "cancelled";
    await appointment.save();

    sendEmail({
      to: appointment.patient.user.email,
      subject: "Your Appointment has been Cancelled",
      html: `
    <h2>Hello ${appointment.patient.user.name},</h2>
    <p>We're writing to let you know that your appointment with Dr. ${
      appointment.doctor.user.name
    } has been <b>cancelled</b>.</p>
    <p><b>Date:</b> ${appointment.date.toDateString()}</p>
    <p><b>Time:</b> ${appointment.startTime} - ${appointment.endTime}</p>
    <p>If you have any questions or would like to reschedule, please contact us or book a new appointment through the platform.</p>
    <p>Regards,<br/>Healthcare Platform Team</p>
  `,
    })
      .then(() => {
        console.log("Cancellation email sent successfully");
      })
      .catch((err) => {
        console.error("Failed to send cancellation email:", err);
      });

    res
      .status(200)
      .json({ message: "Appointment cancelled successfully", appointment });
  } catch (error) {
    next(error);
  }
};


export const completeAppointment = async (req, res, next) => {
  try {
    const appointmentId = req.params.id;
    const appointment = await Appointment.findById(appointmentId);

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }
    if (!(await isAssignedDoctor(appointment, req.user))) {
      return res.status(403).json({ message: "Only the assigned doctor can complete this appointment" });
    }
    if (appointment.status !== "confirmed") {
      return res.status(400).json({ message: "Only confirmed appointments can be completed" });
    }
    if (appointment.status === "completed") {
      return res
        .status(400)
        .json({ message: "Appointment is already completed" });
    }
    appointment.status = "completed";
    await appointment.save();

    res
      .status(200)
      .json({ message: "Appointment completed successfully", appointment });
  } catch (error) {
    next(error);
  }
};


export const getTodaysAppointments = async (req, res, next) => {
  try {
    const doctorId = req.user._id;
    const startOfDay = moment().startOf("day").toDate();
    const endOfDay = moment().endOf("day").toDate();

    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }

    const appointments = await Appointment.find({
      doctor: doctor._id,
      date: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ["pending", "confirmed"] },
    })
      .populate("patient", "name email")
      .sort({ startTime: 1 });

    const approvedAppointments = appointments.filter(
      (appt) => appt.status === "confirmed"
    );
    const pendingAppointments = appointments.filter(
      (appt) => appt.status === "pending"
    );

    res.status(200).json({
      message: "Today's appointments fetched successfully",
      appointments,
      approvedAppointments,
      pendingAppointments,
    });
  } catch (error) {
    next(error);
  }
};


export const getUpcomingWeekAppointments = async (req, res, next) => {
  try {
    const doctorProfile = await Doctor.findOne({ user: req.user._id });
    if (!doctorProfile) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }

    const startOfDay = moment().startOf("day").toDate();
    const endOfWeek = moment().endOf("week").endOf("day").toDate();

    const appointments = await Appointment.find({
      doctor: doctorProfile._id,
      date: { $gte: startOfDay, $lte: endOfWeek },
      status: { $in: ["pending", "confirmed"] },
    })
      .populate("patient", "name email")
      .sort({ date: 1, startTime: 1 });

    const approvedAppointments = appointments.filter(
      (appt) => appt.status === "confirmed"
    );
    const pendingAppointments = appointments.filter(
      (appt) => appt.status === "pending"
    );

    res.status(200).json({
      message: "Upcoming week appointments fetched successfully",
      appointments,
      approvedAppointments,
      pendingAppointments,
    });
  } catch (error) {
    next(error);
  }
};


export const getMonthlyAppointments = async (req, res, next) => {
  try {
    const doctorProfile = await Doctor.findOne({ user: req.user._id });
    if (!doctorProfile) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }

    const startOfMonth = moment().startOf("month").toDate();
    const endOfMonth = moment().endOf("month").endOf("day").toDate();

    const appointments = await Appointment.find({
      doctor: doctorProfile._id,
      date: { $gte: startOfMonth, $lte: endOfMonth },
      status: { $in: ["pending", "confirmed"] },
    })
      .populate("patient", "name email")
      .sort({ date: 1, startTime: 1 });

    const approvedAppointments = appointments.filter(
      (appt) => appt.status === "confirmed"
    );
    const pendingAppointments = appointments.filter(
      (appt) => appt.status === "pending"
    );

    res.status(200).json({
      message: "Monthly appointments fetched successfully",
      appointments,
      approvedAppointments,
      pendingAppointments,
    });
  } catch (error) {
    next(error);
  }
};


export const getTodaysRevenueEstimate = async (req, res, next) => {
  try {
    const doctorProfile = await Doctor.findOne({ user: req.user._id });
    if (!doctorProfile) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }

    const startOfDay = moment().startOf("day").toDate();
    const endOfDay = moment().endOf("day").toDate();

    const appointments = await Appointment.find({
      doctor: doctorProfile._id,
      date: { $gte: startOfDay, $lte: endOfDay },
      status: "confirmed",
    });

    const totalRevenue = appointments.reduce(
      (sum, appt) => sum + doctorProfile.consultationFee,
      0
    );

    res.status(200).json({
      message: "Today's revenue estimate fetched successfully",
      totalRevenue,
    });
  } catch (error) {
    next(error);
  }
};


export const revenueForThisWeek = async (req, res, next) => {
  try {
    const doctorProfile = await Doctor.findOne({ user: req.user._id });
    if (!doctorProfile) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }

    const startOfDay = moment().startOf("day").toDate();
    const endOfWeek = moment().endOf("week").endOf("day").toDate();

    const appointments = await Appointment.find({
      doctor: doctorProfile._id,
      date: { $gte: startOfDay, $lte: endOfWeek },
      status: "confirmed",
    });

    const totalRevenue = appointments.reduce(
      (sum, appt) => sum + doctorProfile.consultationFee,
      0
    );

    res.status(200).json({
      message: "this week's revenue estimate fetched successfully",
      totalRevenue,
    });
  } catch (error) {
    next(error);
  }
};


export const getDoctorPatients = async (req, res, next) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(400).json({ message: "Doctor ID is required" });
    }

    const doctorProfile = await Doctor.findOne({ user: userId });
    if (!doctorProfile) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }

    const doctorId = doctorProfile._id;

    const appointments = await Appointment.find({
      doctor: doctorId,
    })
      .populate({
        path: "patient",
        populate: {
          path: "user",
          select: "name email phone",
        },
      })
      .sort({ date: -1 });

    if (!appointments.length) {
      return res.status(200).json({ patients: [] });
    }

    const patientMap = {};

    for (let appt of appointments) {
      const patientDoc = appt.patient;
      const userDoc = patientDoc?.user;

      if (!patientDoc || !userDoc) continue;

      if (!patientMap[patientDoc._id]) {
        patientMap[patientDoc._id] = {
          _id: patientDoc._id,
          name: userDoc.name,
          email: userDoc.email,
          phone: userDoc.phone,
          gender: patientDoc.gender,
          dateOfBirth: patientDoc.dateOfBirth,
          address: patientDoc.address,
          medicalHistory: patientDoc.medicalHistory || [],
          lastAppointment: appt.date,
          totalVisits: 1,
          appointmentHistory: [
            {
              date: appt.date,
              reason: appt.reason,
              status: appt.status,
              startTime: appt.startTime,
              endTime: appt.endTime,
            },
          ],
        };
      } else {
        patientMap[patientDoc._id].totalVisits += 1;

        if (appt.date > patientMap[patientDoc._id].lastAppointment) {
          patientMap[patientDoc._id].lastAppointment = appt.date;
        }

        patientMap[patientDoc._id].appointmentHistory.push({
          date: appt.date,
          reason: appt.reason,
          status: appt.status,
          startTime: appt.startTime,
          endTime: appt.endTime,
        });
      }
    }

    res.json({ patients: Object.values(patientMap) });
  } catch (error) {
    next(error);
  }
};


export const getPatientAppointments = async (req, res, next) => {
  try {
    const patientID = req.params.id;
    const { status } = req.query;
    if (!patientID) {
      return res.status(400).json({ message: "patient ID is required" });
    }

    if (!mongoose.Types.ObjectId.isValid(patientID)) {
      return res.status(400).json({ message: "Invalid patient ID format" });
    }

    const patient = await Patient.findById(patientID);
    if (!patient) {
      return res.status(400).json({ message: "patient not found" });
    }
    if (req.user.role !== "admin" && patient.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You are not authorized to view these appointments" });
    }

    const query = { patient: patientID };
    if (status && status !== "all") {
      query.status = status;
    }

    query.date = { $gte: new Date() };

    const appointments = await Appointment.find(query)
      .populate({
        path: "patient",
        populate: { path: "user", select: "name email phone" },
      })
      .populate({
        path: "doctor",
        populate: { path: "user", select: "name email phone" },
      })
      .sort({ date: 1 });

    res.status(200).json({
      success: true,
      message: `${query?.status || "all"} appintments fetched succeessful`,
      appointments,
    });
  } catch (error) {
    next(error);
  }
};


export const prescribeMedicines = async (req, res, next) => {
  try {
    const appointmentId = req.params.id;
    const { prescriptionMedicines, prescriptionNotes } = req.body;

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor || appointment.doctor.toString() !== doctor._id.toString()) {
      return res.status(403).json({ message: "Only the appointment doctor can update this prescription" });
    }
    if (!["confirmed", "completed"].includes(appointment.status)) {
      return res.status(400).json({ message: "Prescriptions can only be updated for confirmed or completed appointments" });
    }

    appointment.prescriptionMedicines = prescriptionMedicines || "";
    appointment.prescriptionNotes = prescriptionNotes || "";
    await appointment.save();

    res.status(200).json({
      success: true,
      message: "Prescription saved successfully",
      appointment,
    });
  } catch (error) {
    next(error);
  }
};

export const downloadPrescriptionPdf = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate({ path: "patient", populate: { path: "user", select: "name" } })
      .populate({ path: "doctor", populate: { path: "user", select: "name" } });
    if (!appointment) return res.status(404).json({ success: false, message: "Appointment not found" });

    const isPatient = appointment.patient?.user?._id?.toString() === req.user._id.toString();
    const isDoctor = appointment.doctor?.user?._id?.toString() === req.user._id.toString();
    if (!isPatient && !isDoctor && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "You are not authorized to view this prescription" });
    }
    if (!appointment.prescriptionMedicines?.trim()) {
      return res.status(404).json({ success: false, message: "No prescription is available for this appointment" });
    }

    const pdf = createPrescriptionPdf({
      appointment,
      patientName: appointment.patient?.user?.name,
      doctorName: appointment.doctor?.user?.name ? `Dr. ${appointment.doctor.user.name}` : undefined,
    });
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="prescription-${appointment._id}.pdf"`,
      "Content-Length": pdf.length,
      "Cache-Control": "private, no-store",
    });
    return res.status(200).send(pdf);
  } catch (error) {
    next(error);
  }
};
