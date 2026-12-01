export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  let statusCode = typeof err.statusCode === "number"
    ? err.statusCode
    : (typeof err.status === "number" && err.status >= 400 && err.status <= 599 ? err.status : 500);
  let message = err.message || "Internal Server Error";

  if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Database validation failed";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource identifier";
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "A record with these details already exists";
  } else if (err.code === 20 && err.codeName === "IllegalOperation") {
    statusCode = 503;
    message =
      "This operation requires MongoDB transaction support. Configure MongoDB Atlas or a replica set.";
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Request body contains invalid JSON";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body exceeds the 1 MB limit";
  }

  if (statusCode >= 500 && process.env.NODE_ENV === "production") {
    message = "Internal Server Error";
  }

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    ...(process.env.NODE_ENV !== "production" && statusCode >= 500 ? { detail: err.message } : {}),
  });
};
