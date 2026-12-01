import assert from "node:assert/strict";
import test from "node:test";
import {
  getAppointmentIntervals,
  getRemainingSeatsForInterval,
  resolveAppointmentInterval,
} from "../utils/appointmentSlots.js";

test("generates one-hour appointments separately across split shifts", () => {
  const morning = getAppointmentIntervals("10:00", "14:00");
  const evening = getAppointmentIntervals("16:00", "20:00");

  assert.equal(morning.length, 4);
  assert.equal(evening.length, 4);
  assert.equal(morning.at(-1).endTime, "14:00");
  assert.equal(evening[0].startTime, "16:00");
  assert.equal(
    resolveAppointmentInterval(
      { startTime: "10:00", endTime: "14:00" },
      "14:00",
      "15:00"
    ),
    null
  );
});

test("applies per-hour capacity and counts pending and confirmed bookings", () => {
  const schedule = {
    startTime: "10:00",
    endTime: "14:00",
    durationMinutes: 60,
    maxPatientsPerSlot: 8,
  };
  const interval = { startTime: "10:00", endTime: "11:00" };
  const appointments = Array.from({ length: 7 }, (_, index) => ({
    startTime: interval.startTime,
    endTime: interval.endTime,
    status: index === 0 ? "confirmed" : "pending",
  }));

  assert.equal(getRemainingSeatsForInterval(schedule, appointments, interval), 1);
  assert.equal(
    getRemainingSeatsForInterval(schedule, [...appointments, appointments[0]], interval),
    0
  );
});

test("legacy overlapping appointments block a newly split interval", () => {
  const schedule = {
    startTime: "10:00",
    endTime: "14:00",
    durationMinutes: 60,
    maxPatientsPerSlot: 8,
  };

  assert.equal(
    getRemainingSeatsForInterval(
      schedule,
      [{ startTime: "10:30", endTime: "11:30" }],
      { startTime: "10:00", endTime: "11:00" }
    ),
    0
  );
});

test("eight patients per hour supports at least forty bookings in a five-hour shift", () => {
  const intervals = getAppointmentIntervals("09:00", "14:00");
  const dailyCapacity = intervals.reduce((total, interval) => {
    return total + getRemainingSeatsForInterval(
      { durationMinutes: 60, maxPatientsPerSlot: 8 },
      [],
      interval
    );
  }, 0);

  assert.equal(dailyCapacity, 40);
});
