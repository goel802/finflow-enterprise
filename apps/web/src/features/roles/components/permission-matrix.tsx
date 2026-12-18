"use client";

import * as React from "react";
import {
  ALL_PERMISSIONS,
  PERMISSION_MODULES,
} from "@/features/authorization/data/permissions.catalog";
import type { PermissionKey } from "@/features/authorization/types/authorization.types";
import { summarizePermissions } from "@/features/authorization/utils/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PermissionMatrixProps {
  value: PermissionKey[];
  onChange?: (next: PermissionKey[]) => void;
  readOnly?: boolean;
}

export function PermissionMatrix({
  value,
  onChange,
  readOnly = false,
}: PermissionMatrixProps) {
  const selectedSet = React.useMemo(() => new Set(value), [value]);
  const summary = React.useMemo(() => summarizePermissions(value), [value]);

  const togglePermission = (key: PermissionKey) => {
    if (readOnly || !onChange) return;
    if (selectedSet.has(key)) {
      onChange(value.filter((k) => k !== key));
    } else {
      onChange([...value, key]);
    }
  };

  const toggleModule = (moduleId: string) => {
    if (readOnly || !onChange) return;
    const mod = PERMISSION_MODULES.find((m) => m.id === moduleId);
    if (!mod) return;
    const modKeys = mod.permissions.map((p) => p.key);
    const allSelected = modKeys.every((k) => selectedSet.has(k));
    if (allSelected) {
      const modSet = new Set(modKeys);
      onChange(value.filter((k) => !modSet.has(k)));
    } else {
      const merged = new Set([...value, ...modKeys]);
      onChange(Array.from(merged));
    }
  };

  const selectAll = () => {
    if (readOnly || !onChange) return;
    onChange([...ALL_PERMISSIONS]);
  };

  const clearAll = () => {
    if (readOnly || !onChange) return;
    onChange([]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-slate-900">
            Permission Summary:
          </span>
          <Badge variant="primary">
            {summary.totalGranted} / {summary.totalAvailable} granted
          </Badge>
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={selectAll}
            >
              Select All
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={clearAll}
            >
              Clear All
            </Button>
          </div>
        )}
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {PERMISSION_MODULES.map((mod) => {
          const modKeys = mod.permissions.map((p) => p.key);
          const grantedInMod = modKeys.filter((k) => selectedSet.has(k)).length;
          const allModSelected = grantedInMod === modKeys.length;

          return (
            <div key={mod.id} className="p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {mod.label}
                    </h4>
                    <Badge
                      variant={
                        grantedInMod === 0
                          ? "default"
                          : allModSelected
                            ? "success"
                            : "primary"
                      }
                    >
                      {grantedInMod} / {modKeys.length}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {mod.description}
                  </p>
                </div>

                {!readOnly && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleModule(mod.id)}
                  >
                    {allModSelected ? "Clear Module" : "Select Module"}
                  </Button>
                )}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {mod.permissions.map((perm) => {
                  const checked = selectedSet.has(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors",
                        checked
                          ? "border-blue-200 bg-blue-50/50"
                          : "border-slate-200 bg-white",
                        !readOnly && "cursor-pointer hover:border-slate-300",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={readOnly}
                        onChange={() => togglePermission(perm.key)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900">
                          {perm.label}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {perm.key}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
