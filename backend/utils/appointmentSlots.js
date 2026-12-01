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

export const getHourlyIntervals = (startTime, endTime) => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (start === null || end === null || end <= start) return [];

  const intervals = [];
  for (let slotStart = start; slotStart + 60 <= end; slotStart += 60) {
    intervals.push({
      startTime: formatTime(slotStart),
      endTime: formatTime(slotStart + 60),
    });
  }
  return intervals;
};

export const resolveHourlyInterval = (availability, startTime, endTime) => {
  if (!startTime && !endTime) {
    const intervals = getHourlyIntervals(availability.startTime, availability.endTime);
    return intervals.length === 1 ? intervals[0] : null;
  }
  if (!startTime || !endTime) return null;

  return getHourlyIntervals(availability.startTime, availability.endTime).find(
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
