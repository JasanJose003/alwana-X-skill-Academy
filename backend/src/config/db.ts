import mongoose from "mongoose";
import { env } from "./env";

export async function connectDB(uri = env.mongoUri) {
  mongoose.set("strictQuery", true);
  // Note: injection is prevented by strict Zod validation (every client value reaching a filter is a
  // validated string/ObjectId). Mongoose's global sanitizeFilter is NOT used because it would also
  // neutralise our own $in/$gt/$or queries.
  await mongoose.connect(uri, { autoIndex: true, serverSelectionTimeoutMS: 15000 });
  return mongoose.connection;
}
