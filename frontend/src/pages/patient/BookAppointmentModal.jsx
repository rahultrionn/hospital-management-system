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
  const [availableHourlySlots, setAvailableHourlySlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const selectedDateString = selectedDate?.format("YYYY-MM-DD");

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
      setAvailableHourlySlots([]);
      setSlotsLoading(false);
      return;
    }

    let active = true;
    setSlotsLoading(true);
    setAvailableHourlySlots([]);
    getAvailableSeatsForDoctor(doctor._id, selectedDateString)
      .then((response) => {
        if (active) setAvailableHourlySlots(response.slots || []);
      })
      .catch((error) => {
        if (active) {
          setAvailableHourlySlots([]);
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
      message.error("Please select a valid one-hour appointment time");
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
            disabledDate={(current) =>
              current && current.isBefore(dayjs().startOf("day"), "day")
            }
            onChange={(date) => {
              setSelectedDate(date);
              form.setFieldValue("slotId", undefined);
              if (!date) return;
              const weekday = date.format("dddd");
              if (doctor?.daysOff?.includes(weekday)) {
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
            ) : availableHourlySlots.length > 0 ? (
              <Form.Item
                name="slotId"
                label={`Available one-hour slots for ${selectedDate.format("dddd")}`}
                rules={[{ required: true, message: "Please select a time slot" }]}>
                <Radio.Group>
                  {availableHourlySlots.map((slot) => (
                  <Radio
                    key={`${slot.slotId}-${slot.startTime}`}
                    value={JSON.stringify(slot)}
                  >
                    {dayjs(`2000-01-01T${slot.startTime}`).format("h:mm A")} -{" "}
                    {dayjs(`2000-01-01T${slot.endTime}`).format("h:mm A")}
                  </Radio>
                  ))}
                </Radio.Group>
              </Form.Item>
            ) : (
              <p className="mb-4 text-sm text-gray-500">
                No one-hour appointment slots are available on this day.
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
            className="bg-emerald-500 hover:bg-emerald-600 border-none w-full">
            {mode === "book" ? "Confirm Booking" : "Confirm Reschedule"}
          </Button>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default BookAppointmentModal;
