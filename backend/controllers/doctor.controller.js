import moment from "moment-timezone";
import mongoose from "mongoose";
import { Doctor } from "../models/Doctor.js";
import { User } from "../models/User.js";
import { Patient } from "../models/Patient.js";
import { Appointment } from "../models/Appointment.js";
import { sendEmail } from "../utils/sendEmail.js";
import {
  getAppointmentIntervals,
  isIntervalWithinWorkingPeriod,
  getRemainingSeatsForInterval,
} from "../utils/appointmentSlots.js";

const DAYS_MAP = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const ALL_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const hasOverlappingAvailability = (availability) => {
  const byDay = new Map();
  for (const slot of availability) {
    const daySlots = byDay.get(slot.day) || [];
    daySlots.push(slot);
    byDay.set(slot.day, daySlots);
  }

  return [...byDay.values()].some((daySlots) => {
    const sortedSlots = [...daySlots].sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );
    return sortedSlots.some(
      (slot, index) => index > 0 && slot.startTime < sortedSlots[index - 1].endTime
    );
  });
};

const hasWorkingPeriodShorterThanAnHour = (availability) =>
  availability.some(
    (period) =>
      getAppointmentIntervals(period.startTime, period.endTime, 60).length === 0
  );

const findScheduleConflicts = async ({
  doctor,
  nextAvailability,
  nextDaysOff,
  nextLeaveDates,
  session,
}) => {
  const now = moment.tz("Asia/Kolkata");
  const today = now.format("YYYY-MM-DD");
  let query = Appointment.find({
    doctor: doctor._id,
    date: { $gte: moment.utc().subtract(1, "day").startOf("day").toDate() },
    status: { $in: ["pending", "confirmed"] },
  }).select("date startTime endTime");
  if (session) query = query.session(session);
  const activeAppointments = await query;

  return activeAppointments.filter((appointment) => {
    const appointmentDate = moment.utc(appointment.date);
    const dateString = appointmentDate.format("YYYY-MM-DD");
    if (dateString < today) return false;
    if (dateString === today && appointment.startTime) {
      const appointmentStart = moment.tz(
        `${dateString} ${appointment.startTime}`,
        ["YYYY-MM-DD HH:mm", "YYYY-MM-DD h:mm A"],
        "Asia/Kolkata"
      );
      if (appointmentStart.isValid() && !appointmentStart.isAfter(now)) {
        return false;
      }
    } else if (dateString === today && !appointment.startTime) {
      return false;
    }

    const day = appointmentDate.format("dddd");
    if (nextLeaveDates.includes(dateString) || nextDaysOff.includes(day)) {
      return true;
    }

    const dayPeriods = nextAvailability.filter((period) => period.day === day);
    if (dayPeriods.length === 0) return true;
    if (!appointment.startTime || !appointment.endTime) {
      const currentDayPeriods = doctor.availability.filter(
        (period) => period.day === day
      );
      return currentDayPeriods.length !== dayPeriods.length ||
        currentDayPeriods.some((currentPeriod) =>
          !dayPeriods.some((nextPeriod) =>
            nextPeriod.startTime === currentPeriod.startTime &&
            nextPeriod.endTime === currentPeriod.endTime
          )
        );
    }

    return !dayPeriods.some((period) =>
      isIntervalWithinWorkingPeriod(
        period,
        appointment.startTime,
        appointment.endTime
      )
    );
  });
};

const parseAvailability = (text) => {
  const slots = [];
  const dayKeys = Object.keys(DAYS_MAP);
  const dayIndex = (value) => {
    const normalized = value.trim().toLowerCase().replace(/\.$/, "");
    return dayKeys.findIndex((key) => normalized === key || normalized.startsWith(DAYS_MAP[key].toLowerCase()));
  };
  const to24Hour = (value) => {
    const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
    if (!match) return null;
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const meridiem = match[3]?.toLowerCase();
    if (minute > 59 || (meridiem ? hour < 1 || hour > 12 : hour > 23)) return null;
    if (meridiem) hour = (hour % 12) + (meridiem === "pm" ? 12 : 0);
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  };

  const entries = text.split(";").map((entry) => entry.trim().replace(/[–—]/g, "-"));
  for (const entry of entries) {
    const match = entry.match(/^(.+?)\s+(\d{1,2}:\d{2}\s*(?:am|pm)?)\s*-\s*(\d{1,2}:\d{2}\s*(?:am|pm)?)$/i);
    if (!match) continue;

    const daysPart = match[1].trim().replace(/[,;]$/, "");
    const startTime = to24Hour(match[2]);
    const endTime = to24Hour(match[3]);
    if (!startTime || !endTime || startTime >= endTime) continue;

    let indices = [];
    if (daysPart.includes("-")) {
      const [startDay, endDay] = daysPart.split("-");
      const startIndex = dayIndex(startDay);
      const endIndex = dayIndex(endDay);
      if (startIndex >= 0 && endIndex >= startIndex) {
        indices = dayKeys.slice(startIndex, endIndex + 1).map((_, index) => startIndex + index);
      }
    } else {
      indices = daysPart.split(/[,/]+/).map(dayIndex).filter((index) => index >= 0);
    }

    [...new Set(indices)].forEach((index) => {
      const dayKey = dayKeys[index];
      slots.push({
        day: DAYS_MAP[dayKey],
        startTime,
        endTime,
        durationMinutes: 60,
        maxPatientsPerSlot: 8,
      });
    });
  }

  return slots;
};


export const createDoctorProfile = async (req, res, next) => {
  try {
    const {
      specialization,
      experience,
      consultationFee,
      clinicAddress,
      availability,
    } = req.body;

    if (
      !specialization ||
      experience === undefined ||
      consultationFee === undefined ||
      !clinicAddress ||
      !availability
    ) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existingProfile = await Doctor.findOne({ user: req.user._id });
    if (existingProfile) {
      return res.status(400).json({ message: "Doctor profile already exists" });
    }

    const structuredAvailability = parseAvailability(availability);

    if (structuredAvailability.length === 0) {
      return res.status(400).json({ message: "Invalid availability format" });
    }
    if (hasWorkingPeriodShorterThanAnHour(structuredAvailability)) {
      return res.status(400).json({
        message: "Each working period must be at least 1 hour",
      });
    }
    if (hasOverlappingAvailability(structuredAvailability)) {
      return res.status(400).json({ message: "Working periods cannot overlap" });
    }

    const selectedDays = structuredAvailability.map((slot) => slot.day);
    const daysOff = ALL_DAYS.filter((d) => !selectedDays.includes(d));

    const newDoctor = new Doctor({
      user: req.user._id,
      specialization,
      experience,
      consultationFee,
      clinicAddress,
      availability: structuredAvailability,
      daysOff,
    });

    await newDoctor.save();

    sendEmail({
      to: req.user.email,
      subject: "Doctor Profile Created",
      html: `<p>Your doctor profile is created and pending approval.</p>`,
    }).catch((err) => console.error("Email failed:", err));

    res.status(201).json({
      message: "Doctor profile created successfully",
      doctor: newDoctor,
    });
  } catch (err) {
    next(err);
  }
};


export const updateDoctorProfile = async (req, res, next) => {
  try {
    const doctorId = req.params.id;
    const updates = { ...req.body };

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ message: "Doctor not found" });
    }

    if (doctor.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized action" });
    }

    if (typeof updates.availability === "string") {
      const structuredAvailability = parseAvailability(updates.availability);
      if (structuredAvailability.length === 0) {
        return res.status(400).json({ message: "Invalid availability format" });
      }
      if (hasWorkingPeriodShorterThanAnHour(structuredAvailability)) {
        return res.status(400).json({
          message: "Each working period must be at least 1 hour",
        });
      }
      if (hasOverlappingAvailability(structuredAvailability)) {
        return res.status(400).json({ message: "Working periods cannot overlap" });
      }
      updates.availability = structuredAvailability;
      if (!updates.daysOff) {
        const selectedDays = structuredAvailability.map((slot) => slot.day);
        updates.daysOff = ALL_DAYS.filter((day) => !selectedDays.includes(day));
      }
    }

    if (Array.isArray(updates.availability)) {
      updates.availability = updates.availability.map((period) => ({
        ...period,
        durationMinutes: 60,
        maxPatientsPerSlot:
          period.maxPatientsPerSlot ?? 8,
      }));
    }

    if (updates.leaveDates) {
      updates.leaveDates = [...new Set(updates.leaveDates)].sort();
    }

    let updatedDoctor;
    if (updates.availability || updates.daysOff || updates.leaveDates) {
      const session = await mongoose.startSession();
      let schedulingConflict;
      try {
        await session.withTransaction(async () => {
          const lockedDoctor = await Doctor.findOneAndUpdate(
            { _id: doctorId, user: req.user._id },
            { $inc: { bookingLockVersion: 1 } },
            { new: true, session }
          );
          if (!lockedDoctor) {
            const error = new Error("Doctor not found");
            error.statusCode = 404;
            throw error;
          }

          if (updates.leaveDates) {
            const leaveDateObjects = updates.leaveDates.map(
              (date) => new Date(`${date}T00:00:00.000Z`)
            );
            const leaveAppointments = await Appointment.find({
              doctor: lockedDoctor._id,
              date: { $in: leaveDateObjects },
              status: { $in: ["pending", "confirmed"] },
            })
              .select("date")
              .session(session);
            if (leaveAppointments.length > 0) {
              schedulingConflict = {
                message:
                  "You have pending or confirmed appointments on selected leave dates.",
                conflictDates: [...new Set(
                  leaveAppointments.map((appointment) =>
                    appointment.date.toISOString().slice(0, 10)
                  )
                )],
              };
              return;
            }
          }

          const conflicts = await findScheduleConflicts({
            doctor: lockedDoctor,
            nextAvailability: updates.availability ?? lockedDoctor.availability,
            nextDaysOff: updates.daysOff ?? lockedDoctor.daysOff,
            nextLeaveDates: updates.leaveDates ?? lockedDoctor.leaveDates ?? [],
            session,
          });
          if (conflicts.length > 0) {
            schedulingConflict = {
              message:
                "Working hours cannot be changed because appointments would fall outside the new schedule. Reschedule or cancel those appointments first.",
              conflictAppointments: [...new Map(
                conflicts.map((appointment) => {
                  const date = moment.utc(appointment.date).format("YYYY-MM-DD");
                  return [
                    `${date}-${appointment.startTime}-${appointment.endTime}`,
                    {
                      date,
                      startTime: appointment.startTime,
                      endTime: appointment.endTime,
                    },
                  ];
                })
              ).values()],
            };
            return;
          }

          updatedDoctor = await Doctor.findByIdAndUpdate(
            doctorId,
            updates,
            { new: true, session, runValidators: true }
          );
        });
      } finally {
        await session.endSession();
      }

      if (schedulingConflict) {
        return res.status(409).json(schedulingConflict);
      }
    } else {
      updatedDoctor = await Doctor.findByIdAndUpdate(doctorId, updates, {
        new: true,
        runValidators: true,
      });
    }

    res.status(200).json({
      message: "Doctor profile updated successfully",
      doctor: updatedDoctor,
    });
  } catch (error) {
    next(error);
  }
};


export const deleteDoctorProfileAndAccount = async (req, res, next) => {
  try {
    const doctorId = req.params.id;

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(400).json({ message: "Doctor not found" });
    }

    if (doctor.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized action" });
    }

    await Doctor.findByIdAndDelete(doctorId);
    await User.findByIdAndDelete(doctor.user);

    res.status(200).json({
      message: "Doctor profile and user account deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};


export const listAllDoctors = async (req, res, next) => {
  try {
    const doctors = await Doctor.find({ isApproved: true }).populate(
      "user",
      "name email phone"
    );
    res.status(200).json({ doctors });
  } catch (error) {
    next(error);
  }
};


export const listDoctorsWithFilters = async (req, res, next) => {
  try {
    const { specialization, minFee, maxFee, minExperience, maxExperience } =
      req.body;

    let filter = { isApproved: true };

    if (specialization) {
      filter.specialization = specialization;
    }

    if (minFee || maxFee) {
      filter.consultationFee = {};
      if (minFee) filter.consultationFee.$gte = Number(minFee);
      if (maxFee) filter.consultationFee.$lte = Number(maxFee);
    }

    if (minExperience || maxExperience) {
      filter.experience = {};
      if (minExperience) filter.experience.$gte = Number(minExperience);
      if (maxExperience) filter.experience.$lte = Number(maxExperience);
    }

    const doctors = await Doctor.find(filter).populate("user", "name email");

    res.status(200).json({ message: "doctors find successful", doctors });
  } catch (error) {
    next(error);
  }
};


export const getAvailableSeatsForDoctor = async (req, res, next) => {
  try {
    const doctorId = req.params.id;
    const date = req.query.date;

    if (!doctorId) {
      return res.status(400).json({ message: "Doctor ID is required" });
    }
    if (!date) {
      return res.status(400).json({ message: "Date is required" });
    }

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ message: "Doctor not found" });
    }

    const selectedDate = moment(date).startOf("day");
    const dayOfWeek = selectedDate.format("dddd");
    const selectedDateString = selectedDate.format("YYYY-MM-DD");

    if (doctor.leaveDates?.includes(selectedDateString)) {
      return res.status(200).json({
        success: true,
        message: "Doctor is on leave on this date",
        slots: [],
      });
    }

    if (doctor.daysOff.includes(dayOfWeek)) {
      return res.status(200).json({
        success: true,
        message: "Doctor is off on this date",
        slots: [],
      });
    }

    const availability = doctor.availability.filter((a) => a.day === dayOfWeek);
    if (availability.length === 0) {
      return res.status(200).json({
        success: true,
        message: `Doctor is not available on ${dayOfWeek}s`,
        slots: [],
      });
    }

    const hourlyIntervals = availability.flatMap((schedule) =>
      getAppointmentIntervals(
        schedule.startTime,
        schedule.endTime,
        60
      ).map((interval) => ({
        ...interval,
        schedule,
      }))
    );
    const activeAppointments = await Appointment.find({
      doctor: doctorId,
      date: selectedDate.toDate(),
      status: { $in: ["pending", "confirmed"] },
    }).select("startTime endTime");
    const slots = hourlyIntervals.flatMap(({ schedule, ...interval }) => {
      const remainingSeats = getRemainingSeatsForInterval(
        schedule,
        activeAppointments,
        interval
      );
      return remainingSeats > 0
        ? [{
            date: selectedDate.toDate(),
            day: dayOfWeek,
            slotId: schedule._id,
            ...interval,
            remainingSeats,
          }]
        : [];
    });

    res.status(200).json({
      success: true,
      message: slots.length > 0
        ? "Available slots fetched successfully"
        : "All appointment times are booked for this date",
      slots,
    });
  } catch (error) {
    next(error);
  }
};
