const toMinutes = (time) => {
  if (typeof time !== "string") return null;
  const match = time.trim().match(/^(\d{1,2}):([0-5]\d)\s*(am|pm)?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem === "pm" ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
};

const formatTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const getAppointmentIntervals = (startTime, endTime, durationMinutes = 30) => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (
    start === null ||
    end === null ||
    end <= start ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0
  ) return [];

  const intervals = [];
  for (let slotStart = start; slotStart + durationMinutes <= end; slotStart += durationMinutes) {
    intervals.push({
      startTime: formatTime(slotStart),
      endTime: formatTime(slotStart + durationMinutes),
    });
  }
  return intervals;
};

export const resolveAppointmentInterval = (availability, startTime, endTime) => {
  if (!startTime && !endTime) {
    const intervals = getAppointmentIntervals(availability.startTime, availability.endTime);
    return intervals.length === 1 ? intervals[0] : null;
  }
  if (!startTime || !endTime) return null;

  return getAppointmentIntervals(availability.startTime, availability.endTime).find(
    (interval) => interval.startTime === startTime && interval.endTime === endTime
  ) || null;
};

export const timeIntervalsOverlap = (firstStart, firstEnd, secondStart, secondEnd) => {
  const firstStartMinutes = toMinutes(firstStart);
  const firstEndMinutes = toMinutes(firstEnd);
  const secondStartMinutes = toMinutes(secondStart);
  const secondEndMinutes = toMinutes(secondEnd);

  if (
    firstStartMinutes === null ||
    firstEndMinutes === null ||
    secondStartMinutes === null ||
    secondEndMinutes === null
  ) {
    return true;
  }

  return firstStartMinutes < secondEndMinutes && firstEndMinutes > secondStartMinutes;
};

export const getRemainingSeatsForInterval = (schedule, appointments, interval) => {
  const exactBookings = appointments.filter(
    (appointment) =>
      appointment.startTime === interval.startTime &&
      appointment.endTime === interval.endTime
  ).length;
  const hasLegacyOverlap = appointments.some(
    (appointment) =>
      (appointment.startTime !== interval.startTime ||
        appointment.endTime !== interval.endTime) &&
      timeIntervalsOverlap(
        appointment.startTime,
        appointment.endTime,
        interval.startTime,
        interval.endTime
      )
  );
  const capacity = schedule.maxPatientsPerSlot ?? 4;
  return hasLegacyOverlap ? 0 : Math.max(0, capacity - exactBookings);
};
