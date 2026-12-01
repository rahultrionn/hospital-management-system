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

export const APPOINTMENT_DURATION_MINUTES = 60;
export const DEFAULT_PATIENTS_PER_SLOT = 8;

export const getAppointmentIntervals = (
  startTime,
  endTime,
  durationMinutes = APPOINTMENT_DURATION_MINUTES
) => {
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
  const durationMinutes =
    availability.durationMinutes ?? APPOINTMENT_DURATION_MINUTES;
  if (!startTime && !endTime) {
    const intervals = getAppointmentIntervals(
      availability.startTime,
      availability.endTime,
      durationMinutes
    );
    return intervals.length === 1 ? intervals[0] : null;
  }
  if (!startTime || !endTime) return null;

  return getAppointmentIntervals(
    availability.startTime,
    availability.endTime,
    durationMinutes
  ).find(
    (interval) =>
      interval.startTime === startTime && interval.endTime === endTime
  ) || null;
};

export const isIntervalWithinWorkingPeriod = (
  period,
  startTime,
  endTime
) => {
  const periodStart = toMinutes(period.startTime);
  const periodEnd = toMinutes(period.endTime);
  const intervalStart = toMinutes(startTime);
  const intervalEnd = toMinutes(endTime);
  return (
    periodStart !== null &&
    periodEnd !== null &&
    intervalStart !== null &&
    intervalEnd !== null &&
    intervalStart >= periodStart &&
    intervalEnd <= periodEnd &&
    intervalEnd > intervalStart
  );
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
  const capacity =
    schedule.durationMinutes === undefined
      ? Math.min((schedule.maxPatientsPerSlot ?? 4) * 2, 50)
      : schedule.maxPatientsPerSlot ?? DEFAULT_PATIENTS_PER_SLOT;
  return hasLegacyOverlap ? 0 : Math.max(0, capacity - exactBookings);
};
