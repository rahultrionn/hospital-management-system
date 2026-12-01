import { DB_NAME } from "../constant.js";

export const buildMongoUri = (uri = process.env.MONGO_URI) => {
  if (!uri) throw new Error("MONGO_URI is required. Set a local or MongoDB Atlas connection string.");

  const parsed = new URL(uri);
  if (!["mongodb:", "mongodb+s:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("MONGO_URI must use mongodb:// or mongodb+srv://");
  }

  const database = parsed.pathname.replace(/^\/+|\/+$/g, "");
  if (!database) parsed.pathname = `/${DB_NAME}`;
  return parsed.toString();
};
