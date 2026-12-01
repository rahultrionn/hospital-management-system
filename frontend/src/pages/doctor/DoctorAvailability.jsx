import React, { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { updateProfessionalInfo } from "../../apis/doctor";
import { setDoctorProfile } from "../../redux/slices/doctorProfile";
import toast from "react-hot-toast";

const toMinutes = (time) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || "")) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const getPatientsPerHour = (schedule) =>
  schedule.durationMinutes === undefined
    ? Math.min((schedule.maxPatientsPerSlot ?? 4) * 2, 50)
    : schedule.maxPatientsPerSlot ?? 8;

const DoctorAvailability = () => {
  const doctorProfile = useSelector((state) => state.doctorProfile.profile);
  const dispatch = useDispatch();
  const [error, setError] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [availabilityForm, setAvailabilityForm] = useState({
    weeklySchedule: {
      Monday: { isActive: false, slots: [] },
      Tuesday: { isActive: false, slots: [] },
      Wednesday: { isActive: false, slots: [] },
      Thursday: { isActive: false, slots: [] },
      Friday: { isActive: false, slots: [] },
      Saturday: { isActive: false, slots: [] },
      Sunday: { isActive: false, slots: [] },
    },
    daysOff: [],
    leaveDates: [],
  });
  const [leaveDateInput, setLeaveDateInput] = useState("");

  const daysOfWeek = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  const formatTimeTo12Hour = (time24) => {
    if (!time24) return "";
    const str = time24.toLowerCase().trim();
    
    
    if (str.includes("am") || str.includes("pm")) {
      const isPm = str.includes("pm");
      const cleanTime = str.replace(/[a-z]/g, "");
      const parts = cleanTime.split(":");
      const hours = parseInt(parts[0]) || 0;
      const minutes = parts[1] ? parts[1].padEnd(2, "0").slice(0, 2) : "00";
      return `${hours}:${minutes} ${isPm ? "PM" : "AM"}`;
    }
    
    
    const parts = str.split(":");
    const hour24 = parseInt(parts[0]) || 0;
    const minutes = parts[1] ? parts[1].padEnd(2, "0").slice(0, 2) : "00";
    const ampm = hour24 >= 12 ? "PM" : "AM";
    let hour12 = hour24 % 12;
    if (hour12 === 0) hour12 = 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const formatTimeTo24Hour = (timeStr) => {
    if (!timeStr) return "09:00";
    const str = timeStr.toLowerCase().trim();

    
    if (/^\d{2}:\d{2}$/.test(str)) {
      return str;
    }

    
    if (/^\d+$/.test(str)) {
      const hour = parseInt(str, 10);
      const safeHour = Math.min(23, Math.max(0, hour));
      return `${safeHour.toString().padStart(2, "0")}:00`;
    }

    
    const isPm = str.includes("pm");
    const isAm = str.includes("am");
    const cleanTime = str.replace(/[a-z]/g, "").trim();
    const parts = cleanTime.split(":");
    let hour = parseInt(parts[0], 10) || 0;
    let minute = parseInt(parts[1], 10) || 0;

    if (isPm && hour !== 12) {
      hour += 12;
    } else if (isAm && hour === 12) {
      hour = 0;
    }

    const safeHour = Math.min(23, Math.max(0, hour));
    const safeMinute = Math.min(59, Math.max(0, minute));

    return `${safeHour.toString().padStart(2, "0")}:${safeMinute.toString().padStart(2, "0")}`;
  };

  const editingAvailability = () => {
    const weeklySchedule = {
      Monday: { isActive: false, slots: [] },
      Tuesday: { isActive: false, slots: [] },
      Wednesday: { isActive: false, slots: [] },
      Thursday: { isActive: false, slots: [] },
      Friday: { isActive: false, slots: [] },
      Saturday: { isActive: false, slots: [] },
      Sunday: { isActive: false, slots: [] },
    };
    if (doctorProfile.availability) {
      doctorProfile.availability.forEach((slot) => {
        if (weeklySchedule[slot.day]) {
          weeklySchedule[slot.day].isActive = true;
          weeklySchedule[slot.day].slots.push({
            startTime: formatTimeTo24Hour(slot.startTime),
            endTime: formatTimeTo24Hour(slot.endTime),
            durationMinutes: 60,
            maxPatientsPerSlot: getPatientsPerHour(slot),
          });
        }
      });
    }
    setAvailabilityForm({
      weeklySchedule,
      daysOff: doctorProfile.daysOff || [],
      leaveDates: doctorProfile.leaveDates || [],
    });
    setLeaveDateInput("");
    setIsEditing(true);
  };

  const toggleDayActive = (day) => {
    setAvailabilityForm((prev) => ({
      ...prev,
      weeklySchedule: {
        ...prev.weeklySchedule,
        [day]: {
          ...prev.weeklySchedule[day],
          isActive: !prev.weeklySchedule[day].isActive,
          slots: !prev.weeklySchedule[day].isActive
            ? prev.weeklySchedule[day].slots.length === 0
              ? [
                  {
                    startTime: "09:00",
                    endTime: "17:00",
                    durationMinutes: 60,
                    maxPatientsPerSlot: 8,
                  },
                ]
              : prev.weeklySchedule[day].slots
            : prev.weeklySchedule[day].slots,
        },
      },
    }));
  };

  const addTimeSlot = (day) => {
    setAvailabilityForm((prev) => {
      const slots = prev.weeklySchedule[day].slots;
      const latestEnd = slots.reduce(
        (latest, slot) => Math.max(latest, toMinutes(slot.endTime) ?? 0),
        9 * 60
      );
      if (latestEnd > 22 * 60 + 30) {
        toast.error("No room to add another 1-hour working period after 10:30 PM");
        return prev;
      }
      const formatTime = (minutes) =>
        `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
          minutes % 60
        ).padStart(2, "0")}`;
      const defaultDuration = slots.length === 0 ? 8 * 60 : 4 * 60;
      const end = Math.min(latestEnd + defaultDuration, 23 * 60 + 30);

      return {
        ...prev,
        weeklySchedule: {
          ...prev.weeklySchedule,
          [day]: {
            ...prev.weeklySchedule[day],
            slots: [
              ...slots,
              {
                startTime: formatTime(latestEnd),
                endTime: formatTime(end),
                durationMinutes: 60,
                maxPatientsPerSlot: 8,
              },
            ],
          },
        },
      };
    });
  };

  const applySplitShiftTemplate = (day) => {
    setAvailabilityForm((prev) => ({
      ...prev,
      daysOff: prev.daysOff.filter((dayOff) => dayOff !== day),
      weeklySchedule: {
        ...prev.weeklySchedule,
        [day]: {
          isActive: true,
          slots: [
            { startTime: "10:00", endTime: "14:00", durationMinutes: 60, maxPatientsPerSlot: 8 },
            { startTime: "16:00", endTime: "20:00", durationMinutes: 60, maxPatientsPerSlot: 8 },
          ],
        },
      },
    }));
  };

  const removeTimeSlot = (day, slotIndex) => {
    setAvailabilityForm((prev) => ({
      ...prev,
      weeklySchedule: {
        ...prev.weeklySchedule,
        [day]: {
          ...prev.weeklySchedule[day],
          slots: prev.weeklySchedule[day].slots.filter(
            (_, index) => index !== slotIndex
          ),
        },
      },
    }));
  };

  const updateTimeSlot = (day, slotIndex, field, value) => {
    setAvailabilityForm((prev) => ({
      ...prev,
      weeklySchedule: {
        ...prev.weeklySchedule,
        [day]: {
          ...prev.weeklySchedule[day],
          slots: prev.weeklySchedule[day].slots.map((slot, index) =>
            index === slotIndex ? { ...slot, [field]: value } : slot
          ),
        },
      },
    }));
  };

  const handleDaysOffChange = (day) => {
    const newDaysOff = availabilityForm.daysOff.includes(day)
      ? availabilityForm.daysOff.filter((d) => d !== day)
      : [...availabilityForm.daysOff, day];
    setAvailabilityForm({ ...availabilityForm, daysOff: newDaysOff });
  };

  const addLeaveDate = () => {
    if (!leaveDateInput) {
      toast.error("Choose a date to mark as leave");
      return;
    }
    if (availabilityForm.leaveDates.includes(leaveDateInput)) {
      toast.error("This date is already marked as leave");
      return;
    }
    setAvailabilityForm((prev) => ({
      ...prev,
      leaveDates: [...prev.leaveDates, leaveDateInput].sort(),
    }));
    setLeaveDateInput("");
  };

  const removeLeaveDate = (date) => {
    setAvailabilityForm((prev) => ({
      ...prev,
      leaveDates: prev.leaveDates.filter((leaveDate) => leaveDate !== date),
    }));
  };

  const handleSaveAvailability = async () => {
    try {
      const availability = [];
      for (const [day, dayData] of Object.entries(availabilityForm.weeklySchedule)) {
        if (!dayData.isActive) continue;
        if (dayData.slots.length === 0) {
          toast.error(`Add at least one working period for ${day}`);
          return;
        }

        const sortedSlots = [...dayData.slots].sort((a, b) =>
          a.startTime.localeCompare(b.startTime)
        );
        let previousEnd = -1;
        for (const slot of sortedSlots) {
          const start = toMinutes(slot.startTime);
          const end = toMinutes(slot.endTime);
          if (start === null || end === null || end - start < 60) {
            toast.error(`${day}: each working period must be at least 1 hour`);
            return;
          }
          if (start < previousEnd) {
            toast.error(`${day}: working periods cannot overlap`);
            return;
          }
          previousEnd = end;
          availability.push({
            day,
            startTime: slot.startTime,
            endTime: slot.endTime,
            durationMinutes: 60,
            maxPatientsPerSlot: slot.maxPatientsPerSlot ?? 8,
          });
        }
      }

      const updateData = {
        availability,
        daysOff: availabilityForm.daysOff,
        leaveDates: availabilityForm.leaveDates,
      };
      const result = await updateProfessionalInfo(doctorProfile._id, updateData);
      
      if (result?.doctor) {
        dispatch(setDoctorProfile(result.doctor));
      } else {
        
        dispatch(setDoctorProfile({
          ...doctorProfile,
          availability,
          daysOff: availabilityForm.daysOff,
          leaveDates: availabilityForm.leaveDates,
        }));
      }
      toast.success("Availability saved successfully!");
      setIsEditing(false);
    } catch (err) {
      setError(err.message || "Failed to update availability info");
      toast.error(err.message || "Failed to save availability");
    }
  };

  if (error) {
    return (
      <div className="h-[50vh] flex items-center justify-center">
        <div className="bg-white p-8 rounded-xl shadow-md text-center max-w-md border border-zinc-200">
          <h3 className="text-lg font-semibold text-slate-800 mb-2">Error</h3>
          <p className="text-red-600 font-medium">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-zinc-200 pb-5 mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Doctor Availability</h1>
            <p className="text-slate-500 text-sm mt-1">
              Set the exact hours patients may book. Breaks between working periods stay unavailable.
            </p>
          </div>
          {!isEditing && (
            <button
              onClick={() => editingAvailability()}
              className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-sm transition-colors cursor-pointer shrink-0"
            >
              Edit Availability
            </button>
          )}
        </div>

        {doctorProfile ? (
          <div className="space-y-8">
            {!isEditing ? (
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                <div className="lg:col-span-3 space-y-6">
                  {doctorProfile?.availability?.length > 0 ? (
                    <div className="bg-white rounded-xl shadow-md p-6">
                      <h2 className="text-xl font-semibold text-gray-800 mb-6">
                        Weekly Working Hours
                      </h2>
                      <p className="text-sm text-gray-500 -mt-4 mb-5">
                        Patients book 1-hour appointments. Capacity is set per hour.
                      </p>
                      <div className="grid gap-4">
                        {daysOfWeek.map((day) => {
                          const daySlots = doctorProfile.availability.filter(
                            (slot) => slot.day === day
                          );
                          const isDayOff = doctorProfile.daysOff?.includes(day);
                          return (
                            <div
                              key={day}
                              className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                              <div className="font-medium text-gray-800 w-24">
                                {day}
                              </div>
                              <div className="flex-1 ml-4">
                                {isDayOff ? (
                                  <span className="text-red-600 text-sm">
                                    Day Off - Not Available
                                  </span>
                                ) : daySlots.length > 0 ? (
                                  <div className="flex flex-wrap gap-2">
                                    {daySlots.map((slot, index) => (
                                      <div
                                        key={index}
                                        className="bg-white border border-zinc-200 px-3 py-1 rounded-md text-sm">
                                        {formatTimeTo12Hour(slot.startTime)} -{" "}
                                        {formatTimeTo12Hour(slot.endTime)}
                                        <span className="ml-2 text-gray-500">
                                          (up to {getPatientsPerHour(slot)} patients / hour)
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-gray-500 text-sm italic">
                                    Not available
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl shadow-md p-8 text-center">
                      <h3 className="text-lg font-semibold text-gray-800 mb-2">
                        No Schedule Set
                      </h3>
                      <p className="text-gray-600">
                        Click "Edit Availability" to set your weekly schedule.
                      </p>
                    </div>
                  )}
                  {doctorProfile?.daysOff?.length > 0 && (
                    <div className="bg-white rounded-xl shadow-md p-6">
                      <h2 className="text-xl font-semibold text-gray-800 mb-4">
                        Days Off
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {doctorProfile.daysOff.map((day, index) => (
                          <span
                            key={index}
                            className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-medium">
                            {day}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {doctorProfile?.leaveDates?.length > 0 && (
                    <div className="bg-white rounded-xl shadow-md p-6">
                      <h2 className="text-xl font-semibold text-gray-800 mb-4">
                        Scheduled Leave Dates
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {doctorProfile.leaveDates.map((date) => (
                          <span
                            key={date}
                            className="px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-sm font-medium">
                            {date}
                          </span>
                        ))}
                      </div>
                      <p className="text-sm text-gray-500 mt-3">
                        Patients cannot book appointments on these dates.
                      </p>
                    </div>
                  )}
                </div>
                <div>
                  <div className="bg-white rounded-xl shadow-md p-6">
                    <h3 className="text-lg font-semibold text-gray-800 mb-4">
                      Quick Stats
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between text-gray-700">
                        <span>Active Days</span>
                        <span>
                          {doctorProfile?.availability?.reduce((acc, s) => {
                            if (!acc.includes(s.day)) acc.push(s.day);
                            return acc;
                          }, [])?.length || 0}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>Working Periods</span>
                        <span>{doctorProfile?.availability?.length || 0}</span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>Days Off</span>
                        <span>{doctorProfile?.daysOff?.length || 0}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-md p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-semibold text-gray-800">
                    Edit Weekly Working Hours
                  </h2>
                  <div className="flex space-x-4">
                    <button
                      onClick={handleSaveAvailability}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg font-medium transition">
                      Save Schedule
                    </button>
                    <button
                      onClick={() => setIsEditing(false)}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-6 py-2 rounded-lg font-medium transition">
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="space-y-6">
                  {daysOfWeek.map((day) => (
                    <div
                      key={day}
                      className="border border-zinc-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-3">
                          <input
                            type="checkbox"
                            id={`day-${day}`}
                            checked={
                              availabilityForm.weeklySchedule[day].isActive
                            }
                            onChange={() => toggleDayActive(day)}
                            className="w-5 h-5 text-emerald-600 rounded focus:ring-zinc-800"
                          />
                          <label
                            htmlFor={`day-${day}`}
                            className="text-lg font-medium text-gray-800">
                            {day}
                          </label>
                          {availabilityForm.daysOff.includes(day) && (
                            <span className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded-full font-medium">
                              Day Off
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => applySplitShiftTemplate(day)}
                            className="text-sm bg-sky-100 text-sky-700 px-3 py-1 rounded hover:bg-sky-200 transition">
                            Set 10 AM-2 PM + 4 PM-8 PM
                          </button>
                          {availabilityForm.weeklySchedule[day].isActive && (
                            <button
                              type="button"
                              onClick={() => addTimeSlot(day)}
                              className="text-sm bg-emerald-100 text-emerald-700 px-3 py-1 rounded hover:bg-emerald-200 transition">
                              Add Working Period
                            </button>
                          )}
                        </div>
                      </div>
                      {availabilityForm.weeklySchedule[day].isActive && (
                        <div className="space-y-2 ml-8">
                          <p className="text-xs text-gray-500">
                            Only times inside these periods can be booked. Gaps (such as a lunch break) are unavailable.
                          </p>
                          {availabilityForm.weeklySchedule[day].slots.length ===
                          0 ? (
                            <p className="text-gray-500 italic text-sm">
                              No time slots added
                            </p>
                          ) : (
                            availabilityForm.weeklySchedule[day].slots.map(
                              (slot, slotIndex) => (
                                <div
                                  key={slotIndex}
                                  className="flex items-center space-x-3 p-3 bg-gray-50 rounded">
                                  <input
                                    type="time"
                                    step="3600"
                                    value={slot.startTime}
                                    onChange={(e) =>
                                      updateTimeSlot(
                                        day,
                                        slotIndex,
                                        "startTime",
                                        e.target.value
                                      )
                                    }
                                    className="px-3 py-1 border border-zinc-200 rounded focus:ring-2 focus:ring-zinc-800"
                                  />
                                  <span className="text-gray-500">to</span>
                                  <input
                                    type="time"
                                    step="3600"
                                    value={slot.endTime}
                                    onChange={(e) =>
                                      updateTimeSlot(
                                        day,
                                        slotIndex,
                                        "endTime",
                                        e.target.value
                                      )
                                    }
                                    className="px-3 py-1 border border-zinc-200 rounded focus:ring-2 focus:ring-zinc-800"
                                  />
                                  <label className="text-sm text-gray-600">
                                    Patients / hour:
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="50"
                                    value={slot.maxPatientsPerSlot ?? 8}
                                    onChange={(e) =>
                                      updateTimeSlot(
                                        day,
                                        slotIndex,
                                        "maxPatientsPerSlot",
                                        Number(e.target.value)
                                      )
                                    }
                                    className="w-16 px-2 py-1 border border-zinc-200 rounded focus:ring-2 focus:ring-zinc-800"
                                  />
                                  <button
                                    onClick={() =>
                                      removeTimeSlot(day, slotIndex)
                                    }
                                    className="text-red-500 hover:text-red-700 p-1">
                                    <svg
                                      className="w-4 h-4"
                                      fill="currentColor"
                                      viewBox="0 0 20 20">
                                      <path
                                        fillRule="evenodd"
                                        d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                                        clipRule="evenodd"
                                      />
                                    </svg>
                                  </button>
                                </div>
                              )
                            )
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-8 pt-6 border-t border-zinc-200">
                  <h3 className="text-lg font-medium text-gray-800 mb-4">
                    Days Off (General)
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    {daysOfWeek.map((day) => (
                      <label key={day} className="inline-flex items-center">
                        <input
                          type="checkbox"
                          checked={availabilityForm.daysOff.includes(day)}
                          onChange={() => handleDaysOffChange(day)}
                          className="w-4 h-4 text-red-600 rounded focus:ring-zinc-800"
                        />
                        <span className="ml-2 text-sm text-gray-700">
                          {day}
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    Select days you're not available
                  </p>
                </div>
                <div className="mt-8 pt-6 border-t border-zinc-200">
                  <h3 className="text-lg font-medium text-gray-800 mb-2">
                    Specific Leave Dates
                  </h3>
                  <p className="text-sm text-gray-500 mb-4">
                    Add one-off holidays or leave days. Patients will not be able to book these dates.
                  </p>
                  <div className="flex flex-wrap gap-3 items-center">
                    <input
                      type="date"
                      value={leaveDateInput}
                      onChange={(e) => setLeaveDateInput(e.target.value)}
                      className="px-3 py-2 border border-zinc-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={addLeaveDate}
                      className="bg-amber-100 hover:bg-amber-200 text-amber-800 px-4 py-2 rounded-lg font-medium">
                      Add Leave Date
                    </button>
                  </div>
                  {availabilityForm.leaveDates.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {availabilityForm.leaveDates.map((date) => (
                        <li
                          key={date}
                          className="flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200 rounded-full text-sm">
                          <span>{date}</span>
                          <button
                            type="button"
                            onClick={() => removeLeaveDate(date)}
                            aria-label={`Remove leave date ${date}`}
                            className="text-red-600 hover:text-red-800 font-bold">
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-md p-8 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">
              No Profile Found
            </h3>
            <p className="text-gray-600">
              Unable to load your availability information.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DoctorAvailability;
