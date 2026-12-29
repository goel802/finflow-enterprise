import type { RequestHandler } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  customerActivityIdParamSchema,
  customerIdParamSchema,
  listCustomerActivitiesQuerySchema,
} from "./customers.schemas.js";
import {
  getCustomerActivityById,
  listCustomerActivities,
} from "./customer-activities.service.js";

export const listCustomerActivitiesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = customerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedQuery = listCustomerActivitiesQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer activity query parameters",
        errors: parsedQuery.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await listCustomerActivities(
      ctx,
      parsedParams.data.customerId,
      parsedQuery.data,
    );

    res.status(200).json({
      success: true,
      message: "Customer activities fetched successfully",
      data: result.activities,
      pagination: result.pagination,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const getCustomerActivityDetailsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);

    const parsedParams = customerActivityIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer or activity ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const activity = await getCustomerActivityById(
      ctx,
      parsedParams.data.customerId,
      parsedParams.data.activityId,
    );

    res.status(200).json({
      success: true,
      message: "Customer activity fetched successfully",
      data: activity,
    });
  } catch (error) {
    if (error instanceof TenantResourceNotFoundError) {
      res.status(404).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};
