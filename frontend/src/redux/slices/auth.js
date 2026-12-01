import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../../apis/axios";

export const signupUser = createAsyncThunk(
  "auth/signupUser",
  async (userData, thunkAPI) => {
    try {
      const response = await api.post("/auth/signup", userData);
      if (response.data.token) {
        localStorage.setItem("token", response.data.token);
        localStorage.setItem("user", JSON.stringify(response.data.user));
      }

      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || error.message || "Signup failed"
      );
    }
  }
);

export const signinUser = createAsyncThunk(
  "auth/signinUser",
  async (userData, thunkAPI) => {
    try {
      const credentials = { ...userData };
      if (!credentials.totpCode) delete credentials.totpCode;
      const response = await api.post("/auth/signin", credentials);
      localStorage.setItem("token", response.data.token);
      localStorage.setItem("user", JSON.stringify(response.data.user));

      return response.data;
    } catch (error) {
      return thunkAPI.rejectWithValue({
        message: error.response?.data?.message || "Something went wrong",
        code: error.response?.data?.code || null,
      });
    }
  }
);

export const logoutUser = createAsyncThunk(
  "auth/logoutUser",
  async (_, thunkAPI) => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Logout backend call failed:", error);
    } finally {
      thunkAPI.dispatch(logout());
    }
  }
);


const getStoredUser = () => {
  try {
    const userStr = localStorage.getItem("user");
    if (!userStr || userStr === "undefined" || userStr === "null") return null;
    return JSON.parse(userStr);
  } catch (error) {
    console.error("Failed to parse stored user from localStorage:", error);
    localStorage.removeItem("user");
    return null;
  }
};

const token = localStorage.getItem("token") || null;

const initialState = {
  user: token ? getStoredUser() : null,
  token: token,
  loading: false,
  error: null,
  message: null,
  errorCode: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.errorCode = null;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    },
    setUser: (state, action) => {
      state.user = action.payload;
      if (action.payload) {
        localStorage.setItem("user", JSON.stringify(action.payload));
      } else {
        localStorage.removeItem("user");
      }
    },
    setHasProfile: (state, action) => {
      if (state.user) {
        state.user.hasProfile = action.payload;
      }
    },
    clearError: (state) => {
      state.error = null;
      state.message = null;
      state.errorCode = null;
    },
    clearMessage: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.message = action.payload.message;
        if (action.payload.token) {
          state.user = action.payload.user;
          state.token = action.payload.token;
          localStorage.setItem("token", action.payload.token);
        }
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      .addCase(signinUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signinUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.errorCode = null;
        localStorage.setItem("token", action.payload.token);
      })
      .addCase(signinUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || action.payload;
        state.errorCode = action.payload?.code || null;
      });
  },
});

export const { logout, setUser, setHasProfile, clearError, clearMessage } = authSlice.actions;

export default authSlice.reducer;
