import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  action: { type: String, required: true, maxlength: 100 },
  resource: { type: String, required: true, maxlength: 100 },
  resourceId: { type: String, maxlength: 100 },
  method: { type: String, required: true, maxlength: 10 },
  path: { type: String, required: true, maxlength: 300 },
  statusCode: { type: Number, required: true },
  ip: { type: String, maxlength: 64 },
}, { timestamps: true });

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
