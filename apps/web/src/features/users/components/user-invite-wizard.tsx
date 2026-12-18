"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Info, Send } from "lucide-react";
import { useCreateInvitation } from "../hooks/use-users";
import {
  inviteUserWizardSchema,
  type InviteUserWizardValues,
} from "../schemas/users.schema";
import { PermissionMatrix } from "@/features/roles/components/permission-matrix";
import { useRoles } from "@/features/roles/hooks/use-roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

const STEPS = [
  { id: 1, label: "Personal Info" },
  { id: 2, label: "Organization Info" },
  { id: 3, label: "Role Assignment" },
  { id: 4, label: "Permission Review" },
  { id: 5, label: "Confirmation" },
] as const;

export function UserInviteWizard() {
  const router = useRouter();
  const [step, setStep] = React.useState(1);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const { data: roles = [] } = useRoles();
  const createInvitation = useCreateInvitation();

  const {
    register,
    watch,
    trigger,
    handleSubmit,
    formState: { errors },
  } = useForm<InviteUserWizardValues>({
    resolver: zodResolver(inviteUserWizardSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      jobTitle: "",
      department: "Operations",
      location: "New York, US",
      roleId: "ROLE-OPS",
    },
  });

  const values = watch();
  const selectedRole = roles.find((r) => r.id === values.roleId);

  const handleNext = async () => {
    setErrorMsg(null);
    let valid = true;
    if (step === 1) {
      valid = await trigger(["firstName", "lastName", "email"]);
    } else if (step === 2) {
      valid = await trigger(["jobTitle", "department", "location"]);
    } else if (step === 3) {
      valid = await trigger(["roleId"]);
    }
    if (valid) {
      setStep((s) => Math.min(5, s + 1));
    }
  };

  const onSubmit = (data: InviteUserWizardValues) => {
    setErrorMsg(null);
    createInvitation.mutate(data, {
      onSuccess: () => {
        router.push("/users/invitations");
      },
      onError: (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to create invitation.",
        );
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/users"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Users
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Invite Workspace User
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Multi-step onboarding wizard for provisioning a simulated workspace
          invitation.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <strong>Simulated Invitation:</strong> Completing this wizard creates
          a mock invitation record in session memory. No real email is sent.
        </span>
      </div>

      {/* Stepper */}
      <ol className="grid gap-2 sm:grid-cols-5">
        {STEPS.map((item) => {
          const isCurrent = step === item.id;
          const isDone = step > item.id;
          return (
            <li
              key={item.id}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium ${
                isCurrent
                  ? "border-blue-600 bg-blue-50 text-blue-800"
                  : isDone
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-semibold ring-1 ring-current">
                {isDone ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  item.id
                )}
              </span>
              <span className="truncate">{item.label}</span>
            </li>
          );
        })}
      </ol>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <Card>
          <CardHeader>
            <CardTitle>{STEPS[step - 1].label}</CardTitle>
            <CardDescription>
              Step {step} of {STEPS.length}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inv-first" required>
                    First Name
                  </Label>
                  <Input
                    id="inv-first"
                    placeholder="Daniel"
                    {...register("firstName")}
                  />
                  {errors.firstName && (
                    <p className="text-xs text-red-600">
                      {errors.firstName.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inv-last" required>
                    Last Name
                  </Label>
                  <Input
                    id="inv-last"
                    placeholder="Kim"
                    {...register("lastName")}
                  />
                  {errors.lastName && (
                    <p className="text-xs text-red-600">
                      {errors.lastName.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="inv-email" required>
                    Corporate Email
                  </Label>
                  <Input
                    id="inv-email"
                    type="email"
                    placeholder="daniel.kim@finflow.io"
                    {...register("email")}
                  />
                  {errors.email && (
                    <p className="text-xs text-red-600">
                      {errors.email.message}
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inv-title" required>
                    Job Title
                  </Label>
                  <Input
                    id="inv-title"
                    placeholder="Operations Analyst"
                    {...register("jobTitle")}
                  />
                  {errors.jobTitle && (
                    <p className="text-xs text-red-600">
                      {errors.jobTitle.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inv-dept" required>
                    Department
                  </Label>
                  <Input id="inv-dept" {...register("department")} />
                  {errors.department && (
                    <p className="text-xs text-red-600">
                      {errors.department.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inv-loc" required>
                    Location
                  </Label>
                  <Input id="inv-loc" {...register("location")} />
                  {errors.location && (
                    <p className="text-xs text-red-600">
                      {errors.location.message}
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3">
                <Label htmlFor="inv-role" required>
                  Assign RBAC Role
                </Label>
                <Select id="inv-role" {...register("roleId")}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.permissions.length} permissions)
                    </option>
                  ))}
                </Select>
                {selectedRole && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    {selectedRole.description}
                  </p>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-900">
                    Effective Permissions for{" "}
                    <span className="text-blue-700">
                      {selectedRole?.name ?? values.roleId}
                    </span>
                  </p>
                  <Badge variant="primary">
                    {selectedRole?.permissions.length ?? 0} permissions
                  </Badge>
                </div>
                {selectedRole && (
                  <PermissionMatrix value={selectedRole.permissions} readOnly />
                )}
              </div>
            )}

            {step === 5 && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm">
                <h3 className="font-semibold text-slate-900">
                  Review Invitation Summary
                </h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Invitee</dt>
                    <dd className="font-medium text-slate-900">
                      {values.firstName} {values.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Email</dt>
                    <dd className="font-medium text-slate-900">
                      {values.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">
                      Department & Title
                    </dt>
                    <dd className="font-medium text-slate-900">
                      {values.jobTitle} • {values.department} ({values.location}
                      )
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Assigned Role</dt>
                    <dd className="font-medium text-blue-700">
                      {selectedRole?.name ?? values.roleId}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                Previous
              </Button>
              {step < 5 ? (
                <Button type="button" onClick={handleNext}>
                  Next Step
                </Button>
              ) : (
                <Button type="submit" disabled={createInvitation.isPending}>
                  <Send className="h-4 w-4" />
                  {createInvitation.isPending
                    ? "Creating..."
                    : "Create Simulated Invitation"}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
