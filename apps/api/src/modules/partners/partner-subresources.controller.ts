import type { RequestHandler, Response } from "express";
import {
  TenantResourceNotFoundError,
  requireOrganizationContext,
} from "../../infrastructure/database/tenant-scope.js";
import {
  createPartnerAddressSchema,
  createPartnerContactSchema,
  partnerAddressIdParamSchema,
  partnerContactIdParamSchema,
  partnerIdParamSchema,
  updatePartnerAddressSchema,
  updatePartnerContactSchema,
} from "./partners.schemas.js";
import { PartnerConflictError } from "./partners.service.js";
import {
  createPartnerAddress,
  createPartnerContact,
  deletePartnerAddress,
  deletePartnerContact,
  listPartnerAddresses,
  listPartnerContacts,
  setDefaultPartnerAddress,
  setPrimaryPartnerContact,
  updatePartnerAddress,
  updatePartnerContact,
} from "./partner-subresources.service.js";

function handlePartnerSubresourceError(
  error: unknown,
  res: Response,
  next: (err?: unknown) => void,
): void {
  if (error instanceof TenantResourceNotFoundError) {
    res.status(404).json({ success: false, message: error.message });
    return;
  }
  if (error instanceof PartnerConflictError) {
    res.status(409).json({ success: false, message: error.message });
    return;
  }
  next(error);
}

export const listPartnerAddressesController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const items = await listPartnerAddresses(ctx, parsedParams.data.partnerId);
    res.status(200).json({
      success: true,
      message: "Partner addresses retrieved successfully",
      data: { items },
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const createPartnerAddressController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = createPartnerAddressSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner address payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const address = await createPartnerAddress(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );
    res.status(201).json({
      success: true,
      message: "Partner address created successfully",
      data: address,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const updatePartnerAddressController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerAddressIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or address ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updatePartnerAddressSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner address update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const address = await updatePartnerAddress(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.addressId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Partner address updated successfully",
      data: address,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const setDefaultPartnerAddressController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerAddressIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or address ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const address = await setDefaultPartnerAddress(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.addressId,
    );
    res.status(200).json({
      success: true,
      message: "Default partner address updated successfully",
      data: address,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const deletePartnerAddressController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerAddressIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or address ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const deleted = await deletePartnerAddress(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.addressId,
    );
    res.status(200).json({
      success: true,
      message: "Partner address deleted successfully",
      data: deleted,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const listPartnerContactsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const items = await listPartnerContacts(ctx, parsedParams.data.partnerId);
    res.status(200).json({
      success: true,
      message: "Partner contacts retrieved successfully",
      data: { items },
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const createPartnerContactController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = createPartnerContactSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner contact payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const contact = await createPartnerContact(
      ctx,
      parsedParams.data.partnerId,
      parsedBody.data,
    );
    res.status(201).json({
      success: true,
      message: "Partner contact created successfully",
      data: contact,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const updatePartnerContactController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerContactIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or contact ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const parsedBody = updatePartnerContactSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner contact update payload",
        errors: parsedBody.error.flatten().fieldErrors,
      });
      return;
    }

    const contact = await updatePartnerContact(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.contactId,
      parsedBody.data,
    );
    res.status(200).json({
      success: true,
      message: "Partner contact updated successfully",
      data: contact,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const setPrimaryPartnerContactController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerContactIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or contact ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const contact = await setPrimaryPartnerContact(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.contactId,
    );
    res.status(200).json({
      success: true,
      message: "Primary partner contact updated successfully",
      data: contact,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};

export const deletePartnerContactController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsedParams = partnerContactIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({
        success: false,
        message: "Invalid partner or contact ID",
        errors: parsedParams.error.flatten().fieldErrors,
      });
      return;
    }

    const deleted = await deletePartnerContact(
      ctx,
      parsedParams.data.partnerId,
      parsedParams.data.contactId,
    );
    res.status(200).json({
      success: true,
      message: "Partner contact deleted successfully",
      data: deleted,
    });
  } catch (error) {
    handlePartnerSubresourceError(error, res, next);
  }
};
