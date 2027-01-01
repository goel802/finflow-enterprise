import type { RequestHandler } from "express";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { createUserSchema, listUsersQuerySchema } from "./users.schemas.js";
import {
  createOrganizationUser,
  listOrganizationUsers,
} from "./users.service.js";

export const createUserController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const user = await createOrganizationUser(ctx, parsed.data);
    res.status(201).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const listUsersController: RequestHandler = async (req, res, next) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = listUsersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid user query parameters",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listOrganizationUsers(ctx, parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
