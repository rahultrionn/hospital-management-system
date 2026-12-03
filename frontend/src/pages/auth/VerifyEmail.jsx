import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../apis/axios";

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState(token ? "verifying" : "missing");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [resendFailed, setResendFailed] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api.post("/auth/verify-email", { token })
      .then(({ data }) => {
        if (!cancelled) {
          setStatus("success");
          setMessage(data.message);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setStatus("error");
          setMessage(error.response?.data?.message || "This verification link is invalid or expired.");
        }
      });
    return () => { cancelled = true; };
  }, [token]);

  const resend = async (event) => {
    event.preventDefault();
    setResending(true);
    setResendMessage("");
    setResendFailed(false);
    try {
      const { data } = await api.post("/auth/resend-verification", { email });
      setResendMessage(data.message);
    } catch (error) {
      setResendFailed(true);
      setResendMessage(error.response?.data?.message || "Could not resend the link. Please try again later.");
    } finally {
      setResending(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg text-center">
        <h1 className="text-2xl font-bold text-slate-900">Email verification</h1>
        <p className="mt-4 text-slate-600">
          {status === "verifying" ? "Verifying your email…" : message}
        </p>
        {status === "success" && (
          <Link className="mt-6 inline-block rounded-lg bg-emerald-600 px-5 py-3 font-semibold text-white" to="/auth/signin">
            Go to sign in
          </Link>
        )}
        {(status === "error" || status === "missing") && (
          <form className="mt-6 space-y-3 text-left" onSubmit={resend}>
            <label className="block text-sm font-medium text-slate-700" htmlFor="verification-email">
              Resend a verification link
            </label>
            <input
              id="verification-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              placeholder="Email address"
            />
            <button type="submit" disabled={resending} className="w-full rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
              {resending ? "Sending…" : "Resend link"}
            </button>
            {resendMessage && (
              <p role="status" aria-live="polite" className={`text-sm ${resendFailed ? "text-red-700" : "text-emerald-700"}`}>
                {resendMessage}
              </p>
            )}
          </form>
        )}
        <p className="mt-6 text-sm text-slate-600">
          <Link className="text-emerald-700 hover:underline" to="/auth/signin">Back to sign in</Link>
        </p>
      </section>
    </main>
  );
};

export default VerifyEmail;
