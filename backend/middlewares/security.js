import rateLimit, { ipKeyGenerator } from "express-rate-limit";


export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  limit: 10000, 
  standardHeaders: "draft-7", 
  legacyHeaders: false, 
  message: {
    success: false,
    message: "Too many requests from this IP, please try again after 15 minutes",
  },
});


export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  // Slow credential stuffing and automated signup attempts from one IP.
  limit: 10, 
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login/registration attempts, please try again after 15 minutes",
  },
});

export const perUserRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id
    ? `user:${req.user._id}`
    : `ip:${ipKeyGenerator(req.ip)}`,
  message: {
    success: false,
    message: "Too many requests. Please try again in a minute.",
  },
});
