import type { RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  createCustomerAddressSchema,
  createCustomerContactSchema,
  customerAddressIdParamSchema,
  customerContactIdParamSchema,
  customerIdParamSchema,
  updateCustomerAddressSchema,
  updateCustomerContactSchema,
} from "./customers.schemas.js";
import { CustomerConflictError } from "./customers.service.js";
import {
  createCustomerAddress,
  createCustomerContact,
  deleteCustomerAddress,
  deleteCustomerContact,
  listCustomerAddresses,
  listCustomerContacts,
  updateCustomerAddress,
  updateCustomerContact,
} from "./customer-subresources.service.js";

function handleSubresourceError(
  error: unknown,
  res: Response,
  next: (err?: unknown) => void,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof CustomerConflictError) {
    res.status(409).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

export const listCustomerAddressesController: RequestHandler = async (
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

    const addresses = await listCustomerAddresses(
      ctx,
      parsedParams.data.customerId,
    );
    res.status(200).json({
      success: true,
      message: "Customer addresses fetched successfully",
      data: addresses,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const createCustomerAddressController: RequestHandler = async (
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

    const parsedBody = createCustomerAddressSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer address payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const address = await createCustomerAddress(
      ctx,
      parsedParams.data.customerId,
      parsedBody.data,
    );
    res.status(201).json({
      success: true,
      message: "Customer address created successfully",
      data: address,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const updateCustomerAddressController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = customerAddressIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer or address ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updateCustomerAddressSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer address update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const address = await updateCustomerAddress(
      ctx,
      parsedParams.data.customerId,
      parsedParams.data.addressId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Customer address updated successfully",
      data: address,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const deleteCustomerAddressController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = customerAddressIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer or address ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const deleted = await deleteCustomerAddress(
      ctx,
      parsedParams.data.customerId,
      parsedParams.data.addressId,
    );
    res.status(200).json({
      success: true,
      message: "Customer address deleted successfully",
      data: deleted,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const listCustomerContactsController: RequestHandler = async (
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

    const contacts = await listCustomerContacts(
      ctx,
      parsedParams.data.customerId,
    );
    res.status(200).json({
      success: true,
      message: "Customer contacts fetched successfully",
      data: contacts,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const createCustomerContactController: RequestHandler = async (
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

    const parsedBody = createCustomerContactSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer contact payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const contact = await createCustomerContact(
      ctx,
      parsedParams.data.customerId,
      parsedBody.data,
    );
    res.status(201).json({
      success: true,
      message: "Customer contact created successfully",
      data: contact,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const updateCustomerContactController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = customerContactIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer or contact ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updateCustomerContactSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer contact update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const contact = await updateCustomerContact(
      ctx,
      parsedParams.data.customerId,
      parsedParams.data.contactId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Customer contact updated successfully",
      data: contact,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};

export const deleteCustomerContactController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = customerContactIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid customer or contact ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const deleted = await deleteCustomerContact(
      ctx,
      parsedParams.data.customerId,
      parsedParams.data.contactId,
    );
    res.status(200).json({
      success: true,
      message: "Customer contact deleted successfully",
      data: deleted,
    });
  } catch (error) {
    handleSubresourceError(error, res, next);
  }
};
