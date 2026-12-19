import { Schema, model } from "mongoose";
const settingSchema = new Schema(
  {
    key: { type: String, default: "global", unique: true },
    platformName: { type: String, default: "alwanXskillacademy", maxlength: 80 },
    supportEmail: { type: String, default: "", maxlength: 200 },
    maintenanceMode: { type: Boolean, default: false },
    maintenanceMessage: { type: String, default: "The platform is under maintenance. Please check back soon.", maxlength: 500 },
    allowStudentPasswordChange: { type: Boolean, default: true },
    completionThreshold: { type: Number, default: 90, min: 50, max: 100 },
  },
  { timestamps: true }
);
export const Setting = model("Setting", settingSchema);
export async function getSettings() {
  return (await Setting.findOne({ key: "global" })) ?? (await Setting.create({ key: "global" }));
}
