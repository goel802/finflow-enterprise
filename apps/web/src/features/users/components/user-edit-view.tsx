"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Info, Save } from "lucide-react";
import { useUpdateUser, useUserDetail } from "../hooks/use-users";
import { updateUserSchema, type UpdateUserValues } from "../schemas/users.schema";
import { useRoles } from "@/features/roles/hooks/use-roles";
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
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

export function UserEditView({ userId }: { userId: string }) {
  const router = useRouter();
  const { data: user, isLoading } = useUserDetail(userId);
  const { data: roles = [] } = useRoles();
  const updateUser = useUpdateUser(userId);

  const [pendingValues, setPendingValues] =
    React.useState<UpdateUserValues | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UpdateUserValues>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      jobTitle: "",
      department: "",
      location: "",
      roleId: "",
      mfaEnabled: true,
    },
  });

  React.useEffect(() => {
    if (user) {
      reset({
        firstName: user.firstName,
        lastName: user.lastName,
        jobTitle: user.jobTitle,
        department: user.department,
        location: user.location,
        roleId: user.roleId,
        mfaEnabled: user.mfaEnabled,
      });
    }
  }, [user, reset]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">User not found.</p>
          <Link
            href="/users"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Users
          </Link>
        </CardContent>
      </Card>
    );
  }

  const executeSave = (values: UpdateUserValues) => {
    setErrorMsg(null);
    updateUser.mutate(values, {
      onSuccess: () => {
        setPendingValues(null);
        router.push(`/users/${user.id}`);
      },
      onError: (err) => {
        setPendingValues(null);
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to update user.",
        );
      },
    });
  };

  const onSubmit = (values: UpdateUserValues) => {
    if (values.roleId !== user.roleId) {
      setPendingValues(values);
      return;
    }
    executeSave(values);
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/users/${user.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to User Details
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Edit {user.firstName} {user.lastName}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {user.id} • {user.email}
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          Updates are saved in session memory only. Removing the last active
          administrator&apos;s admin role is blocked.
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Profile & Role Assignment</CardTitle>
          <CardDescription>
            Update user metadata, RBAC role, and simulated MFA requirement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-first" required>
                  First Name
                </Label>
                <Input id="edit-first" {...register("firstName")} />
                {errors.firstName && (
                  <p className="text-xs text-red-600">
                    {errors.firstName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-last" required>
                  Last Name
                </Label>
                <Input id="edit-last" {...register("lastName")} />
                {errors.lastName && (
                  <p className="text-xs text-red-600">
                    {errors.lastName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-title" required>
                  Job Title
                </Label>
                <Input id="edit-title" {...register("jobTitle")} />
                {errors.jobTitle && (
                  <p className="text-xs text-red-600">
                    {errors.jobTitle.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-dept" required>
                  Department
                </Label>
                <Input id="edit-dept" {...register("department")} />
                {errors.department && (
                  <p className="text-xs text-red-600">
                    {errors.department.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-loc" required>
                  Location
                </Label>
                <Input id="edit-loc" {...register("location")} />
                {errors.location && (
                  <p className="text-xs text-red-600">
                    {errors.location.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-role" required>
                  Assigned Role
                </Label>
                <Select id="edit-role" {...register("roleId")}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
                {errors.roleId && (
                  <p className="text-xs text-red-600">
                    {errors.roleId.message}
                  </p>
                )}
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                {...register("mfaEnabled")}
              />
              <div>
                <span className="text-sm font-medium text-slate-900">
                  Simulated MFA Enforcement
                </span>
                <p className="text-xs text-slate-500">
                  Marks whether MFA is required for this user in the simulated
                  directory.
                </p>
              </div>
            </label>

            <div className="flex items-center justify-end gap-2">
              <Link
                href={`/users/${user.id}`}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <Button type="submit" disabled={updateUser.isPending}>
                <Save className="h-4 w-4" />
                {updateUser.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        title="Confirm Role Reassignment"
        description={`Changing ${user.firstName} ${user.lastName}'s role updates their simulated permissions immediately.`}
        confirmLabel="Confirm Role Change"
        variant="primary"
        isLoading={updateUser.isPending}
        onConfirm={() => {
          if (pendingValues) executeSave(pendingValues);
        }}
        onCancel={() => setPendingValues(null)}
      />
    </div>
  );
}
