import type { RequestHandler } from "express";
import { loginSchema } from "./auth.schemas.js";
import {
  AuthenticationError,
  verifyLoginCredentials,
  type AuthUserRepository,
} from "./auth.service.js";

export function createLoginController(
  userRepository?: AuthUserRepository,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid login request",
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const user = await verifyLoginCredentials(parsed.data, userRepository);

      res.status(200).json({
        success: true,
        message: "Login credentials verified successfully",
        data: {
          user,
        },
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  };
}

export const loginController: RequestHandler = createLoginController();
