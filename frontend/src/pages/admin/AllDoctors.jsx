import React, { useEffect, useState } from "react";
import { Tabs, Table, Button, Empty, Spin, message, Modal, Descriptions } from "antd";
import { Search } from "lucide-react";
import {
  allDoctors,
  approveDoctor,
  rejectDoctor,
  updateDoctorLeaveDates,
} from "../../apis/admin";

const AllDoctors = () => {
  const [doctors, setDoctors] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState(null);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [leaveDateInput, setLeaveDateInput] = useState("");
  const [savingLeaveDates, setSavingLeaveDates] = useState(false);

  const fetchDoctors = async () => {
    setLoading(true);
    try {
      const res = await allDoctors();
      setDoctors(res.doctors || []);
    } catch (err) {
      console.error(err);
      setErrors(err.message || "Error fetching doctors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(searchTerm), 400);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const handleApprove = async (id) => {
    try {
      await approveDoctor(id);
      message.success("Doctor approved successfully");
      fetchDoctors();
    } catch (err) {
      message.error(err.response?.data?.message || "Error approving doctor");
    }
  };

  const handleReject = async (id) => {
    try {
      await rejectDoctor(id);
      message.success("Doctor rejected successfully");
      fetchDoctors();
    } catch (err) {
      message.error(err.response?.data?.message || "Error rejecting doctor");
    }
  };

  const addLeaveDate = () => {
    if (!leaveDateInput) {
      message.error("Choose a date to mark as leave");
      return;
    }
    const leaveDates = selectedDoctor?.leaveDates || [];
    if (leaveDates.includes(leaveDateInput)) {
      message.error("This date is already marked as leave");
      return;
    }
    setSelectedDoctor({
      ...selectedDoctor,
      leaveDates: [...leaveDates, leaveDateInput].sort(),
    });
    setLeaveDateInput("");
  };

  const saveLeaveDates = async () => {
    if (!selectedDoctor) return;
    setSavingLeaveDates(true);
    try {
      const { doctor } = await updateDoctorLeaveDates(
        selectedDoctor._id,
        selectedDoctor.leaveDates || []
      );
      setSelectedDoctor((current) => ({
        ...current,
        leaveDates: doctor.leaveDates || [],
      }));
      setDoctors((current) =>
        current.map((item) =>
          item._id === doctor._id ? { ...item, leaveDates: doctor.leaveDates } : item
        )
      );
      message.success("Doctor leave dates updated");
    } catch (err) {
      message.error(err.message || "Error updating doctor leave dates");
    } finally {
      setSavingLeaveDates(false);
    }
  };

  const filteredDoctors = doctors
    .filter((doc) => {
      if (statusFilter === "approved") return doc.status === "approved";
      if (statusFilter === "rejected") return doc.status === "rejected";
      if (statusFilter === "pending") return doc.status === "pending";
      return true;
    })
    .filter((doc) => {
      const name = doc?.user?.name?.toLowerCase() || "";
      const spec = doc?.specialization?.toLowerCase() || "";
      return (
        name.includes(debouncedSearch.toLowerCase()) ||
        spec.includes(debouncedSearch.toLowerCase())
      );
    });

  const columns = [
    {
      title: "Name",
      dataIndex: ["user", "name"],
      render: (name) => <span className="font-medium text-gray-700">{name}</span>,
    },
    {
      title: "Email",
      dataIndex: ["user", "email"],
      render: (email) => <span className="text-gray-600">{email}</span>,
    },
    {
      title: "Specialization",
      dataIndex: "specialization",
      render: (spec) => <span className="text-gray-600">{spec}</span>,
    },
    {
      title: "Status",
      render: (_, record) => {
        const statusColors = {
          approved: "bg-green-100 text-green-700 border-zinc-200",
          rejected: "bg-red-100 text-red-700 border-zinc-200",
          pending: "bg-orange-100 text-orange-700 border-zinc-200",
        };
        return (
          <span
            className={`px-3 py-1 rounded-full border text-sm font-medium ${
              statusColors[record.status] || ""
            }`}
          >
            {record.status.charAt(0).toUpperCase() + record.status.slice(1)}
          </span>
        );
      },
    },
    {
      title: "Actions",
      render: (_, record) => (
        <div className="flex gap-2">
          <Button
            onClick={() => {
              setSelectedDoctor(record);
              setDetailsVisible(true);
            }}
          >
            Details
          </Button>

          {record.status === "pending" && (
            <>
              <Button onClick={() => handleApprove(record._id)}>Approve</Button>
              <Button danger onClick={() => handleReject(record._id)}>
                Reject
              </Button>
            </>
          )}

          {record.status === "rejected" && (
            <Button
              type="primary"
              onClick={() => handleApprove(record._id)}
            >
              Re-Approve
            </Button>
          )}

          {record.status === "approved" && (
            <Button
              type="primary" danger
              onClick={() => handleReject(record._id)}
            >
              Reject
            </Button>
          )}
        </div>
      ),
    },
  ];

  const getEmptyText = () => {
    switch (statusFilter) {
      case "approved":
        return "No approved doctors found";
      case "rejected":
        return "No rejected doctors found";
      case "pending":
        return "No pending doctors found";
      default:
        return "No doctors available";
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 pb-5 mb-8">

        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">All Doctors</h1>
        <p className="text-slate-500 text-sm mt-1">Manage all registered doctors and their approval status</p>
      
      </div>

      <div className="relative w-full max-w-2xl mx-auto mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 h-5 w-5" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by Name or Specialization"
          className="w-full pl-12 pr-4 py-3 rounded-full border border-zinc-200 bg-white shadow-sm placeholder-gray-400 text-gray-700 focus:ring-2 focus:ring-zinc-800 focus:shadow-lg transition-all duration-300 ease-in-out"
        />
      </div>

      <div className="max-w-7xl mx-auto bg-white rounded-xl shadow-lg p-6 border border-zinc-200">
        <Tabs
          activeKey={statusFilter}
          onChange={setStatusFilter}
          items={[
            { key: "all", label: "All" },
            { key: "approved", label: "Approved" },
            { key: "pending", label: "Pending" },
            { key: "rejected", label: "Rejected" },
          ]}
        />
        <div className="overflow-x-auto mt-4">
          <Table
            rowKey="_id"
            scroll={{ x: "max-content" }}
            columns={columns}
            dataSource={filteredDoctors}
            loading={{ spinning: loading, indicator: <Spin size="large" /> }}
            className="rounded-lg shadow-sm"
            pagination={{ className: "mt-4" }}
            locale={{ emptyText: <Empty description={getEmptyText()} /> }}
          />
        </div>
      </div>

      <Modal
        open={detailsVisible}
        onCancel={() => setDetailsVisible(false)}
        footer={null}
        centered
        title={<h2 className="text-xl font-bold text-teal-700">Doctor Profile</h2>}
      >
        {selectedDoctor && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="Name">{selectedDoctor.user?.name}</Descriptions.Item>
            <Descriptions.Item label="Email">{selectedDoctor.user?.email}</Descriptions.Item>
            <Descriptions.Item label="Specialization">{selectedDoctor.specialization}</Descriptions.Item>
            <Descriptions.Item label="Experience">{selectedDoctor.experience} years</Descriptions.Item>
            <Descriptions.Item label="Consultation Fee">Rs. {selectedDoctor.consultationFee}</Descriptions.Item>
            <Descriptions.Item label="Clinic Address">{selectedDoctor.clinicAddress}</Descriptions.Item>
            <Descriptions.Item label="Days Off">
              {selectedDoctor.daysOff?.join(", ") || "None"}
            </Descriptions.Item>
          </Descriptions>
        )}
        {selectedDoctor && (
          <div className="mt-5">
            <h3 className="font-semibold text-gray-800 mb-2">Manage Specific Leave Dates</h3>
            <p className="text-sm text-gray-500 mb-3">
              Patients cannot book the selected doctor on these dates. Leave dates with pending or confirmed appointments cannot be saved.
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="date"
                value={leaveDateInput}
                onChange={(e) => setLeaveDateInput(e.target.value)}
                className="px-3 py-2 border border-zinc-200 rounded-lg"
              />
              <Button onClick={addLeaveDate}>Add Date</Button>
            </div>
            {(selectedDoctor.leaveDates || []).length > 0 && (
              <ul className="mt-3 space-y-2">
                {selectedDoctor.leaveDates.map((date) => (
                  <li
                    key={date}
                    className="flex items-center justify-between bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 text-sm">
                    <span>{date}</span>
                    <Button
                      size="small"
                      danger
                      onClick={() =>
                        setSelectedDoctor((current) => ({
                          ...current,
                          leaveDates: current.leaveDates.filter(
                            (leaveDate) => leaveDate !== date
                          ),
                        }))
                      }>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              type="primary"
              className="mt-4"
              loading={savingLeaveDates}
              onClick={saveLeaveDates}>
              Save Leave Dates
            </Button>
          </div>
        )}
      </Modal>

      {errors && (
        <p className="text-center text-red-500 mt-4 font-semibold">{errors}</p>
      )}
    </div>
  );
};

export default AllDoctors;
