import React, { useEffect, useState } from "react";
import { Table, Button, Empty, Spin, message, Popconfirm, Modal, Descriptions } from "antd";
import { Search } from "lucide-react";
import { approveDoctor, getNotApprovedDoctors, rejectDoctor } from "../../apis/admin";

const ApproveDoctors = () => {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);

  const [actionLoading, setActionLoading] = useState(false);

  const fetchDoctors = async () => {
    setLoading(true);
    try {
      const res = await getNotApprovedDoctors();
      setDoctors(res.doctors || []);
    } catch (err) {
      message.error("Error fetching doctors");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
    const refreshInterval = setInterval(fetchDoctors, 20000);
    return () => clearInterval(refreshInterval);
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(searchTerm), 500);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const filteredDoctors = doctors.filter((doc) => {
    const name = doc?.user?.name?.toLowerCase() || "";
    const specialization = doc?.specialization?.toLowerCase() || "";
    const search = debouncedSearch.toLowerCase();
    return name.includes(search) || specialization.includes(search);
  });

  const handleApprove = async (id) => {
    setActionLoading(true);
    try {
      await approveDoctor(id);
      message.success("Doctor approved successfully");
      await fetchDoctors();
    } catch (err) {
      message.error(err.response?.data?.message || "Error approving doctor");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDisapprove = async (id) => {
    setActionLoading(true);
    try {
      await rejectDoctor(id);
      message.success("Doctor disapproved successfully");
      await fetchDoctors();
    } catch (err) {
      message.error(err.response?.data?.message || "Error disapproving doctor");
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveSelected = async () => {
    if (!selectedRowKeys.length) return;
    setActionLoading(true);
    const results = await Promise.allSettled(selectedRowKeys.map((id) => approveDoctor(id)));
    const approvedCount = results.filter((result) => result.status === "fulfilled").length;
    const failedCount = results.length - approvedCount;

    if (approvedCount) {
      message.success(`${approvedCount} doctor${approvedCount === 1 ? "" : "s"} approved`);
    }
    if (failedCount) {
      message.error(`${failedCount} doctor${failedCount === 1 ? "" : "s"} could not be approved`);
    }

    setSelectedRowKeys([]);
    await fetchDoctors();
    setActionLoading(false);
  };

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
      render: (text) => <span className="text-gray-600">{text}</span>,
    },
    {
      title: "Clinic Address",
      dataIndex: "clinicAddress",
      render: (text) => <span className="text-gray-600">{text || "—"}</span>,
    },
    {
      title: "Actions",
      render: (_, record) => (
        <div className="flex gap-2">
          <Button
            className="border-zinc-200 hover:border-zinc-800 hover:text-teal-600"
            disabled={actionLoading}
            onClick={() => {
              setSelectedDoctor(record);
              setDetailsVisible(true);
            }}
          >
            Details
          </Button>

          <Popconfirm
            title="Approve this doctor?"
            onConfirm={() => handleApprove(record._id)}
            okText="Yes"
            cancelText="No"
            disabled={actionLoading}
          >
            <Button
              loading={actionLoading}
              disabled={actionLoading}
              className="border-zinc-200 hover:border-zinc-800 hover:text-teal-600"
            >
              Approve
            </Button>
          </Popconfirm>

          <Popconfirm
            title="Disapprove this doctor?"
            onConfirm={() => handleDisapprove(record._id)}
            okText="Yes"
            cancelText="No"
            disabled={actionLoading}
          >
            <Button
              danger
              loading={actionLoading}
              disabled={actionLoading}
              className="border-zinc-200 hover:border-zinc-800 hover:text-red-600"
            >
              Reject
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Doctor Approvals</h1>
          <p className="text-slate-500 text-sm mt-1">Review doctor profiles before approving access</p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={fetchDoctors} loading={loading}>Refresh</Button>
          <Popconfirm
            title={`Approve ${selectedRowKeys.length} selected doctor${selectedRowKeys.length === 1 ? "" : "s"}?`}
            description="Approve only profiles whose credentials you have reviewed."
            onConfirm={handleApproveSelected}
            okText="Approve selected"
            cancelText="Cancel"
            disabled={!selectedRowKeys.length || actionLoading}
          >
            <Button type="primary" disabled={!selectedRowKeys.length || actionLoading} loading={actionLoading}>
              Approve selected ({selectedRowKeys.length})
            </Button>
          </Popconfirm>
        </div>
      </div>

      <div className="relative w-full max-w-2xl mx-auto">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 h-5 w-5" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by Name or Specialization"
          className="w-full pl-12 pr-4 py-3 rounded-full border border-zinc-200 bg-white 
            shadow-sm placeholder-gray-400 text-gray-700 
            focus:outline-none focus:border-transparent 
            focus:ring-2 focus:ring-zinc-800 focus:shadow-lg
            transition-all duration-300 ease-in-out"
        />
      </div>

      <div className="max-w-7xl mx-auto bg-white rounded-xl shadow-lg p-6 border border-zinc-200 mt-6">
        <div className="overflow-x-auto mt-4">
          <Table
            rowKey="_id"
            rowSelection={{
              selectedRowKeys,
              onChange: setSelectedRowKeys,
              preserveSelectedRowKeys: true,
            }}
            scroll={{ x: "max-content" }}
            columns={columns}
            dataSource={filteredDoctors}
            loading={{ spinning: loading, indicator: <Spin size="large" /> }}
            className="rounded-lg shadow-sm"
            pagination={{ className: "mt-4" }}
            locale={{ emptyText: <Empty description="No doctors awaiting approval" /> }}
          />
        </div>
      </div>

      <Modal
        open={detailsVisible}
        onCancel={() => setDetailsVisible(false)}
        footer={null}
        centered
        title={
          <h2 className="text-xl font-bold text-teal-700">Doctor Profile</h2>
        }>
        {selectedDoctor && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="Name">
              {selectedDoctor.user?.name}
            </Descriptions.Item>
            <Descriptions.Item label="Email">
              {selectedDoctor.user?.email}
            </Descriptions.Item>
            <Descriptions.Item label="Phone">
              {selectedDoctor.user?.phone}
            </Descriptions.Item>
            <Descriptions.Item label="Specialization">
              {selectedDoctor.specialization}
            </Descriptions.Item>
            <Descriptions.Item label="Experience">
              {selectedDoctor.experience} years
            </Descriptions.Item>
            <Descriptions.Item label="Consultation Fee">
              Rs.{selectedDoctor.consultationFee}
            </Descriptions.Item>
            <Descriptions.Item label="Clinic Address">
              {selectedDoctor.clinicAddress}
            </Descriptions.Item>
            <Descriptions.Item label="Days Off">
              {selectedDoctor.daysOff?.join(", ") || "None"}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

    </div>
  );
};

export default ApproveDoctors;
