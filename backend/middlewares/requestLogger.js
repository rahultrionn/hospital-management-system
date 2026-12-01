export const requestLogger = (req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const path = req.route?.path
      ? `${req.baseUrl}${req.route.path}`
      : "<unmatched-route>";
    console.info(`${new Date().toISOString()} ${req.method} ${path} ${res.statusCode} ${elapsedMs.toFixed(1)}ms`);
  });
  next();
};
