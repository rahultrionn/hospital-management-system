import React, { useState, useEffect } from "react";
import {
  Modal,
  Form,
  Input,
  DatePicker,
  Button,
  Descriptions,
  Radio,
  Spin,
  message,
} from "antd";
import { getAvailableSeatsForDoctor } from "../../apis/doctor";
import dayjs from "dayjs";
import weekday from "dayjs/plugin/weekday";
import localeData from "dayjs/plugin/localeData";
dayjs.extend(weekday);
dayjs.extend(localeData);

const toMinutes = (time) => {
  const match = time?.match(/^(\d{1,2}):([0-5]\d)\s*(am|pm)?$/i);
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

const BookAppointmentModal = ({
  visible,
  onCancel,
  doctor,
  appointment,
  mode = "book",
  onSubmit,
}) => {
  const [form] = Form.useForm();
  const [selectedDate, setSelectedDate] = useState(null);
  const [availableAppointmentSlots, setAvailableAppointmentSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  const selectedDateString = selectedDate?.format("YYYY-MM-DD");
  const selectedSlotValue = Form.useWatch("slotId", form);

  useEffect(() => {
    if (mode === "reschedule" && appointment) {
      const date = dayjs(appointment.date);
      setSelectedDate(date);
      form.setFieldsValue({
        date,
        reason: appointment.reason,
      });
    }
  }, [mode, appointment, form]);

  useEffect(() => {
    if (!doctor?._id || !selectedDateString) {
      setAvailableAppointmentSlots([]);
      setAvailabilityMessage("");
      setSlotsLoading(false);
      return;
    }

    let active = true;
    setSlotsLoading(true);
    setAvailableAppointmentSlots([]);
    setAvailabilityMessage("");
    getAvailableSeatsForDoctor(doctor._id, selectedDateString)
      .then((response) => {
        if (active) {
          setAvailableAppointmentSlots(response.slots || []);
          setAvailabilityMessage(response.message || "");
        }
      })
      .catch((error) => {
        if (active) {
          setAvailableAppointmentSlots([]);
          setAvailabilityMessage("Could not load available times. Please try again.");
          message.error(error.message || "Failed to fetch available times");
        }
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [doctor?._id, selectedDateString]);

  const handleFinish = (values) => {
    if (mode === "book" && !doctor?._id) {
      message.error("Doctor profile not found");
      return;
    }

    let selectedSlot;
    try {
      selectedSlot = JSON.parse(values.slotId);
    } catch {
      message.error("Please select a valid 30-minute appointment time");
      return;
    }

    const payload = {
      reason: values.reason,
      slotId: selectedSlot.slotId,
      startTime: selectedSlot.startTime,
      endTime: selectedSlot.endTime,
    };

    if (mode === "book") {
      payload.date = values.date.format("YYYY-MM-DD");
      payload.doctorId = doctor._id;
    }

    if (mode === "reschedule") {
      payload.newDate = values.date.format("YYYY-MM-DD");
    }

    try {
      onSubmit(payload, mode);
      form.resetFields();
      setSelectedDate(null);
    } catch {
      message.error("Could not submit appointment details");
    }
  };

  return (
    <Modal
      open={visible}
      onCancel={() => {
        form.resetFields();
        setSelectedDate(null);
        onCancel();
      }}
      footer={null}
      centered
      title={
        <h2 className="text-xl font-bold text-emerald-600">
          {mode === "book" ? "Book Appointment" : "Reschedule Appointment"}
        </h2>
      }>
      {doctor && (
        <div className="mb-4">
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="Doctor">
              {doctor.user?.name}
            </Descriptions.Item>
            <Descriptions.Item label="Specialization">
              {doctor.specialization}
            </Descriptions.Item>
            <Descriptions.Item label="Consultation Fee">
              Rs.{doctor.consultationFee}
            </Descriptions.Item>
          </Descriptions>
        </div>
      )}

      <Form layout="vertical" form={form} onFinish={handleFinish}>
        <Form.Item
          label="Select Date"
          name="date"
          rules={[{ required: true, message: "Please select a date" }]}>
          <DatePicker
            className="w-full"
            format="YYYY-MM-DD"
            disabledDate={(current) => {
              if (!current) return false;
              if (current.isBefore(dayjs().startOf("day"), "day")) return true;

              const day = current.format("dddd");
              if (doctor?.leaveDates?.includes(current.format("YYYY-MM-DD"))) {
                return true;
              }
              return doctor?.daysOff?.includes(day) ||
                !doctor?.availability?.some((schedule) => {
                  if (schedule.day !== day) return false;
                  const start = toMinutes(schedule.startTime);
                  const end = toMinutes(schedule.endTime);
                  return start !== null && end !== null && end - start >= 30;
                });
            }}
            onChange={(date) => {
              setSelectedDate(date);
              form.setFieldValue("slotId", undefined);
              if (!date) return;
              const weekday = date.format("dddd");
              const dateString = date.format("YYYY-MM-DD");
              if (doctor?.leaveDates?.includes(dateString)) {
                Modal.error({
                  title: "Doctor is Unavailable",
                  content: "Doctor is on leave on this date. Please choose another date.",
                });
              } else if (doctor?.daysOff?.includes(weekday)) {
                Modal.error({
                  title: "Doctor is Unavailable",
                  content: `Doctor is off on ${weekday}. Please choose another date.`,
                });
              }
            }}
          />
        </Form.Item>

        {selectedDate && (
          <>
            {slotsLoading ? (
              <div className="mb-4 text-center">
                <Spin size="small" /> <span className="ml-2">Loading available times...</span>
              </div>
            ) : availableAppointmentSlots.length > 0 ? (
              <Form.Item
                name="slotId"
                label={`Available 30-minute slots for ${selectedDate.format("dddd")}`}
                rules={[{ required: true, message: "Please select a time slot" }]}>
                <Radio.Group>
                  {availableAppointmentSlots.map((slot) => (
                  <Radio
                    key={`${slot.slotId}-${slot.startTime}`}
                    value={JSON.stringify(slot)}
                  >
                    {dayjs(`2000-01-01T${slot.startTime}`).format("h:mm A")} -{" "}
                    {dayjs(`2000-01-01T${slot.endTime}`).format("h:mm A")}
                    <span className="ml-1 text-xs text-gray-500">
                      ({slot.remainingSeats} spots left)
                    </span>
                  </Radio>
                  ))}
                </Radio.Group>
              </Form.Item>
            ) : (
              <p className="mb-4 text-sm text-gray-500">
                {availabilityMessage || "No 30-minute appointment slots are available on this date."}
              </p>
            )}
          </>
        )}

        <Form.Item label="Reason for Appointment" name="reason">
          <Input.TextArea rows={3} placeholder="Optional reason" />
        </Form.Item>

        <Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            disabled={
              !selectedDate ||
              slotsLoading ||
              availableAppointmentSlots.length === 0 ||
              !selectedSlotValue
            }
            className="bg-emerald-500 hover:bg-emerald-600 border-none w-full">
            {mode === "book" ? "Confirm Booking" : "Confirm Reschedule"}
          </Button>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default BookAppointmentModal;
