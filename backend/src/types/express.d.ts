import { Types } from "mongoose";
declare global {
  namespace Express {
    interface Request {
      user?: {
        _id: Types.ObjectId;
        name: string;
        username: string;
        email: string;
        role: "admin" | "student";
        status: string;
        expiresAt: Date | null;
        canChangePassword: boolean;
        mustChangePassword: boolean;
      };
      sessionId?: string;
      csrfToken?: string;
    }
  }
}
export {};
