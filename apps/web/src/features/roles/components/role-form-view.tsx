"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Info, Lock, Save } from "lucide-react";
import {
  useCreateRole,
  useRoleDetail,
  useUpdateRole,
} from "../hooks/use-roles";
import { roleFormSchema, type RoleFormValues } from "../schemas/roles.schema";
import { PermissionMatrix } from "./permission-matrix";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

interface RoleFormViewProps {
  mode: "create" | "edit";
  roleId?: string;
}

export function RoleFormView({ mode, roleId }: RoleFormViewProps) {
  const router = useRouter();
  const { data: existingRole, isLoading } = useRoleDetail(roleId ?? "");
  const createRole = useCreateRole();
  const updateRole = useUpdateRole(roleId ?? "");

  const [pendingValues, setPendingValues] =
    React.useState<RoleFormValues | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: {
      name: "",
      description: "",
      permissions: ["customers.view", "reports.view"],
    },
  });

  React.useEffect(() => {
    if (mode === "edit" && existingRole) {
      reset({
        name: existingRole.name,
        description: existingRole.description,
        permissions: [...existingRole.permissions],
      });
    }
  }, [mode, existingRole, reset]);

  if (mode === "edit" && isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (mode === "edit" && !existingRole) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">Role not found.</p>
          <Link
            href="/roles"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Roles
          </Link>
        </CardContent>
      </Card>
    );
  }

  const executeSave = (values: RoleFormValues) => {
    setErrorMessage(null);
    if (mode === "create") {
      createRole.mutate(values, {
        onSuccess: (created) => {
          router.push(`/roles/${created.id}`);
        },
        onError: (err) => {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to create role.",
          );
          setPendingValues(null);
        },
      });
      return;
    }

    updateRole.mutate(values, {
      onSuccess: (updated) => {
        setPendingValues(null);
        router.push(`/roles/${updated.id}`);
      },
      onError: (err) => {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to update role.",
        );
        setPendingValues(null);
      },
    });
  };

  const onSubmit = (values: RoleFormValues) => {
    if (mode === "edit" && existingRole && existingRole.assignedUserIds.length > 0) {
      setPendingValues(values);
      return;
    }
    executeSave(values);
  };

  const isPending = createRole.isPending || updateRole.isPending;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={mode === "edit" && roleId ? `/roles/${roleId}` : "/roles"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {mode === "edit" ? "Back to Role Details" : "Back to Roles"}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {mode === "create"
              ? "Create Custom Role"
              : `Edit ${existingRole?.name ?? "Role"}`}
          </h1>
          {existingRole?.isSystemRole && (
            <Badge variant="navy">
              <Lock className="mr-1 h-3 w-3" />
              System Role
            </Badge>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Define role metadata and configure granular module permissions.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          Role changes are stored in session memory only and logged to the
          simulated audit trail.
        </span>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Role Details</CardTitle>
            <CardDescription>
              System role names are locked; custom role names can be edited.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="role-name" required>
                Role Name
              </Label>
              <Input
                id="role-name"
                disabled={Boolean(existingRole?.isSystemRole)}
                placeholder="e.g. Regional Finance Reviewer"
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-red-600">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role-description" required>
                Description
              </Label>
              <Textarea
                id="role-description"
                rows={3}
                placeholder="Describe responsibilities, approval boundaries, and intended audience..."
                {...register("description")}
              />
              {errors.description && (
                <p className="text-xs text-red-600">
                  {errors.description.message}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Permission Matrix</CardTitle>
            <CardDescription>
              Select individual permissions or toggle entire modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {errors.permissions && (
              <p className="text-xs text-red-600">
                {errors.permissions.message}
              </p>
            )}
            <Controller
              name="permissions"
              control={control}
              render={({ field }) => (
                <PermissionMatrix
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-2">
          <Link
            href={mode === "edit" && roleId ? `/roles/${roleId}` : "/roles"}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <Button type="submit" disabled={isPending}>
            <Save className="h-4 w-4" />
            {isPending
              ? "Saving..."
              : mode === "create"
                ? "Create Role"
                : "Save Changes"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        title="Confirm Sensitive Role Update"
        description={`This role is currently assigned to ${existingRole?.assignedUserIds.length ?? 0} workspace user(s). Saving these permission changes will immediately affect their simulated UI access.`}
        confirmLabel="Confirm Update"
        variant="primary"
        isLoading={isPending}
        onConfirm={() => {
          if (pendingValues) executeSave(pendingValues);
        }}
        onCancel={() => setPendingValues(null)}
      />
    </div>
  );
}
