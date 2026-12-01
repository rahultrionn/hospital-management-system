import api from "./axios";

export const createDoctorProfile = async (formData) => {
  try {
    const response = await api.post("/doctor/create-profile", formData);
    return response.data;
  } catch (error) {
    const backendMessage =
      error?.response?.data?.message ||
      error?.message ||
      "Error creating doctor profile";

    throw new Error(backendMessage);
  }
};

export const updateProfessionalInfo = async (id, professionalForm) => {
  try {
    const { data } = await api.put(
      `/doctor/profile/update/${id}`,
      professionalForm
    );
    return data;
  } catch (error) {
    const backendMessage =
      error?.response?.data?.message ||
      error?.message ||
      "Error doctor profile";
    const conflictDates = error?.response?.data?.conflictDates;
    throw new Error(
      conflictDates?.length
        ? `${backendMessage} Dates: ${conflictDates.join(", ")}`
        : backendMessage
    );
  }
};

export const listAllDoctors = async () => {
  try {
    const { data } = await api.get("/doctor/doctors");
    console.log(data);
    return data;
  } catch (error) {
    const backendMessage =
      error?.response?.data?.message ||
      error?.message ||
      "Error doctor profile";
    throw new Error(backendMessage);
  }
};

export const getAvailableSeatsForDoctor = async (id, date) => {
  try {
    const { data } = await api.get(`/doctor/all-seats/${id}`, {
      params: { date },
    });
    return data;
  } catch (error) {
    const backendMessage =
      error?.response?.data?.message ||
      error?.message ||
      "Error fetching available appointment times";
    throw new Error(backendMessage);
  }
};
