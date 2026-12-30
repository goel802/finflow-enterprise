import { Router, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { resolveOrganizationContext } from "../../middleware/organization-context.js";
import {
  archivePartnerController,
  createPartnerController,
  getPartnerDetailsController,
  listPartnersController,
  updatePartnerController,
  updatePartnerStatusController,
} from "./partners.controller.js";
import {
  createPartnerAddressController,
  createPartnerContactController,
  deletePartnerAddressController,
  deletePartnerContactController,
  listPartnerAddressesController,
  listPartnerContactsController,
  setDefaultPartnerAddressController,
  setPrimaryPartnerContactController,
  updatePartnerAddressController,
  updatePartnerContactController,
} from "./partner-subresources.controller.js";
import {
  archivePartnerDocumentController,
  getPartnerDocumentController,
  getPartnerVerificationController,
  listPartnerDocumentsController,
  registerPartnerDocumentController,
  requestPartnerDocumentDownloadUrlController,
  resubmitPartnerVerificationController,
  reviewPartnerDocumentController,
  reviewPartnerVerificationController,
  submitPartnerVerificationController,
  updatePartnerDocumentMetadataController,
} from "./partner-kyc.controller.js";
import {
  createPartnerBankAccountController,
  deactivatePartnerBankAccountController,
  getPartnerBankAccountController,
  listPartnerBankAccountsController,
  setPrimaryPartnerBankAccountController,
  updatePartnerBankAccountController,
  verifyPartnerBankAccountController,
} from "./partner-bank.controller.js";
import {
  getPartnerActivityDetailsController,
  listPartnerActivitiesController,
  listPartnerAuditLogsController,
} from "./partner-activities.controller.js";

export const partnersRouter: RouterType = Router();

partnersRouter.get(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnersController,
);

partnersRouter.get(
  "/:partnerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  getPartnerDetailsController,
);

partnersRouter.post(
  "/",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.create"),
  createPartnerController,
);

partnersRouter.patch(
  "/:partnerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerController,
);

partnersRouter.patch(
  "/:partnerId/status",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerStatusController,
);

partnersRouter.delete(
  "/:partnerId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.delete"),
  archivePartnerController,
);

// Partner Addresses
partnersRouter.get(
  "/:partnerId/addresses",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerAddressesController,
);

partnersRouter.post(
  "/:partnerId/addresses",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  createPartnerAddressController,
);

partnersRouter.patch(
  "/:partnerId/addresses/:addressId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerAddressController,
);

partnersRouter.patch(
  "/:partnerId/addresses/:addressId/default",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  setDefaultPartnerAddressController,
);

partnersRouter.delete(
  "/:partnerId/addresses/:addressId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  deletePartnerAddressController,
);

// Partner Contacts
partnersRouter.get(
  "/:partnerId/contacts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerContactsController,
);

partnersRouter.post(
  "/:partnerId/contacts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  createPartnerContactController,
);

partnersRouter.patch(
  "/:partnerId/contacts/:contactId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerContactController,
);

partnersRouter.patch(
  "/:partnerId/contacts/:contactId/primary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  setPrimaryPartnerContactController,
);

partnersRouter.delete(
  "/:partnerId/contacts/:contactId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  deletePartnerContactController,
);

// Partner KYC Documents
partnersRouter.get(
  "/:partnerId/documents",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerDocumentsController,
);

partnersRouter.post(
  "/:partnerId/documents",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  registerPartnerDocumentController,
);

partnersRouter.get(
  "/:partnerId/documents/:documentId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  getPartnerDocumentController,
);

partnersRouter.patch(
  "/:partnerId/documents/:documentId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerDocumentMetadataController,
);

partnersRouter.delete(
  "/:partnerId/documents/:documentId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  archivePartnerDocumentController,
);

partnersRouter.post(
  "/:partnerId/documents/:documentId/download-url",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  requestPartnerDocumentDownloadUrlController,
);

partnersRouter.post(
  "/:partnerId/documents/:documentId/review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.verify"),
  reviewPartnerDocumentController,
);

// Partner Verification Workflow
partnersRouter.get(
  "/:partnerId/verification",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  getPartnerVerificationController,
);

partnersRouter.post(
  "/:partnerId/verification/submit",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  submitPartnerVerificationController,
);

partnersRouter.post(
  "/:partnerId/verification/review",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.verify"),
  reviewPartnerVerificationController,
);

partnersRouter.post(
  "/:partnerId/verification/resubmit",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  resubmitPartnerVerificationController,
);

// Partner Bank Accounts
partnersRouter.get(
  "/:partnerId/bank-accounts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerBankAccountsController,
);

partnersRouter.post(
  "/:partnerId/bank-accounts",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  createPartnerBankAccountController,
);

partnersRouter.get(
  "/:partnerId/bank-accounts/:bankAccountId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  getPartnerBankAccountController,
);

partnersRouter.patch(
  "/:partnerId/bank-accounts/:bankAccountId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  updatePartnerBankAccountController,
);

partnersRouter.patch(
  "/:partnerId/bank-accounts/:bankAccountId/primary",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  setPrimaryPartnerBankAccountController,
);

partnersRouter.delete(
  "/:partnerId/bank-accounts/:bankAccountId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.update"),
  deactivatePartnerBankAccountController,
);

partnersRouter.post(
  "/:partnerId/bank-accounts/:bankAccountId/verify",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.verify"),
  verifyPartnerBankAccountController,
);

// Partner Activities & Audit Logs
partnersRouter.get(
  "/:partnerId/activities",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  listPartnerActivitiesController,
);

partnersRouter.get(
  "/:partnerId/activities/:activityId",
  authenticate,
  resolveOrganizationContext,
  requirePermission("partners.read"),
  getPartnerActivityDetailsController,
);

partnersRouter.get(
  "/:partnerId/audit-logs",
  authenticate,
  resolveOrganizationContext,
  requirePermission("audit_logs.read"),
  listPartnerAuditLogsController,
);
