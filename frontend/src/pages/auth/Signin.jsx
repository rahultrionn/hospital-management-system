import React, { useEffect, useState } from "react";
import Navbar from "../../components/Navbar";
import { FaLock } from "react-icons/fa";
import { MdEmail, MdWarning } from "react-icons/md";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { signinUser, clearError, clearMessage } from "../../redux/slices/auth";
import PasswordInput from "../../components/PasswordInput";

const Signin = () => {
  const dispatch = useDispatch();
  const { loading, error, errorCode, user, token } = useSelector((state) => state.auth);
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isExpired = searchParams.get("expired") === "true";

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    totpCode: "",
  });

  useEffect(() => {
    if (user && token) {
      if (user.role === "admin") {
        navigate("/admin/dashboard");
      } else if (!user.hasProfile) {
        if (user.role === "doctor") {
          navigate("/doctor/create-profile");
        } else if (user.role === "patient") {
          navigate("/patient/create-profile");
        }
      } else {
        if (user.role === "doctor") {
          navigate("/doctor/dashboard");
        } else if (user.role === "patient") {
          navigate("/patient/dashboard");
        }
      }
    }
  }, [user, token, navigate]);

  useEffect(() => {
    dispatch(clearError());
    return () => {
      dispatch(clearError());
    };
  }, [dispatch]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    dispatch(name === "totpCode" ? clearMessage() : clearError());

    if (errors[name]) {
      const newErrors = { ...errors };
      delete newErrors[name];
      setErrors(newErrors);
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.email) {
      newErrors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = "Email is not valid";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    } else if (formData.password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }

    if (errorCode === "TOTP_REQUIRED" && !/^\d{6}$/.test(formData.totpCode)) {
      newErrors.totpCode = "Enter the 6-digit code from your authenticator app";
    }

    return newErrors;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    dispatch(signinUser(formData));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white shadow-lg rounded-2xl p-6 sm:p-8 border border-zinc-200">
        <div className="flex flex-col items-center mb-6">
          <h2 className="text-3xl font-extrabold text-gray-800 my-0.5">
            Sign In
          </h2>
          <p className="text-gray-500 font-bold">
            Welcome back! Please login to continue.
          </p>
        </div>

        {isExpired && (
          <div className="bg-amber-50 border border-zinc-200 text-amber-800 rounded-xl p-3 mb-4 text-xs font-semibold flex items-center gap-2 shadow-sm">
            <MdWarning className="text-amber-600 text-base shrink-0" />
            <span>Your session has expired. Please sign in again.</span>
          </div>
        )}

        {error && (
          <div className="bg-red-100 text-red-600 border border-zinc-200 rounded p-2 mb-4 text-sm text-center">
            {error}
          </div>
        )}

        <form className="space-y-6" onSubmit={handleSubmit}>
          <div>
            <div className="flex items-center border-b-2 border-zinc-200 focus-within:border-zinc-800 px-3 py-2">
              <MdEmail className="text-gray-400 text-xl mr-2" />
              <input
                name="email"
                autoComplete="off"
                type="email"
                placeholder="Email"
                className="w-full outline-none text-gray-700"
                value={formData.email}
                onChange={handleChange}
              />
            </div>
            {errors.email && (
              <p className="text-red-500 text-sm mt-1">{errors.email}</p>
            )}
          </div>

          {errorCode === "TOTP_REQUIRED" && (
            <div>
              <label className="block text-sm text-gray-600 mb-1" htmlFor="totpCode">Authenticator code</label>
              <input
                id="totpCode"
                name="totpCode"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6-digit code"
                className="w-full border-b-2 border-zinc-200 focus:border-zinc-800 px-3 py-2 outline-none"
                value={formData.totpCode}
                onChange={handleChange}
              />
              {errors.totpCode && <p className="text-red-500 text-sm mt-1">{errors.totpCode}</p>}
            </div>
          )}

          <div>
            <div className="flex items-center border-b-2 border-zinc-200 focus-within:border-zinc-800 px-3 py-2">
              <FaLock className="text-gray-400 text-lg mr-2" />
              <PasswordInput
                name="password"
                placeholder="Password"
                autoComplete="current-password"
                maxLength={128}
                className="w-full outline-none text-gray-700"
                value={formData.password}
                onChange={handleChange}
              />
            </div>
            {errors.password && (
              <p className="text-red-500 text-sm mt-1">{errors.password}</p>
            )}
          </div>

          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center space-x-2">
              <input type="checkbox" className="accent-emerald-500" />
              <span className="text-gray-600">Remember me</span>
            </label>
            <button type="button" className="text-emerald-600 hover:underline">
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full cursor-pointer bg-emerald-500 hover:bg-emerald-600 text-white py-2 rounded-lg font-semibold shadow-md ${
              loading && "bg-emerald-300"
            }`}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="text-center text-sm text-gray-600 mt-6">
          Don’t have an account?
          <Link
            to="/auth/signup"
            className="text-emerald-500 px-1 font-medium hover:underline">
            Sign up
          </Link>
        </p>
      </div>
      </div>
    </div>
  );
};

export default Signin;
