import mongoose from "mongoose";
import { getMongoUri } from "@/lib/env";

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const globalCache = globalThis as typeof globalThis & {
  __autoprintMongoose?: MongooseCache;
};

const cached: MongooseCache =
  globalCache.__autoprintMongoose ?? (globalCache.__autoprintMongoose = { conn: null, promise: null });

export async function dbConnect(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    mongoose.set("strictQuery", true);
    cached.promise = mongoose.connect(getMongoUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
      bufferCommands: false,
    });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    throw error;
  }
}
