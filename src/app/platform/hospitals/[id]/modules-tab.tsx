"use client";

import { useState } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToastProvider, ToastViewport } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { toggleModuleAction } from "@/app/platform/hospitals/module-actions";

export default function HospitalModulesTab({
  hospitalId,
  modules,
}: {
  hospitalId: string;
  modules: Array<{
    key: string;
    name: string;
    description: string | undefined;
    enabled: boolean;
    requires: string[];
    softRequires: string[];
    sort: number;
    isDeferred: boolean;
    isCore: boolean;
  }>;
}) {
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const { toast } = useToast();

  const toggleModule = async (moduleKey: string, currentlyEnabled: boolean) => {
    if (reason.trim().length < 3) {
      toast({
        title: "Reason required",
        description: "Enter a reason before changing a module.",
        variant: "destructive",
      });
      return;
    }

    setPending((current) => new Set([...current, moduleKey]));
    try {
      const formData = new FormData();
      formData.append("hospitalId", hospitalId);
      formData.append("moduleKey", moduleKey);
      formData.append("enabled", String(!currentlyEnabled));
      formData.append("reason", reason.trim());

      const result = await toggleModuleAction(formData);
      if (!result.ok) {
        toast({
          title: "Module not changed",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Module updated",
        description: `Module ${!currentlyEnabled ? "enabled" : "disabled"} successfully.`,
      });
      setReason("");
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update module.",
        variant: "destructive",
      });
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(moduleKey);
        return next;
      });
    }
  };

  return (
    <ToastProvider>
      <div className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold">Modules</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Enable or disable modules for this hospital. Core modules are always enabled and hard
            dependencies must stay enabled.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="module-reason">Reason for change</Label>
          <Textarea
            id="module-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why this module is being enabled or disabled."
            className="min-h-[70px]"
          />
          <p className="text-xs text-muted-foreground">
            Required. The change is recorded in the platform audit log.
          </p>
        </div>

        <div className="rounded-lg border border-border p-4">
          <div className="space-y-3">
            {modules.map((mod) => {
              const missingDeps = mod.requires.filter(
                (required) => !modules.find((item) => item.key === required)?.enabled,
              );
              const missingSoftDeps = mod.softRequires.filter(
                (required) => !modules.find((item) => item.key === required)?.enabled,
              );

              return (
                <div
                  key={mod.key}
                  className={`rounded-lg border p-3 ${
                    mod.enabled ? "border-indigo-200 bg-indigo-50" : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Switch
                      checked={mod.enabled}
                      onCheckedChange={() => toggleModule(mod.key, mod.enabled)}
                      disabled={pending.has(mod.key) || mod.isCore}
                      aria-label={`Toggle ${mod.name}`}
                    />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{mod.name}</span>
                        {mod.isCore ? (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                            core
                          </span>
                        ) : null}
                        {mod.isDeferred ? (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                            deferred
                          </span>
                        ) : null}
                        {missingDeps.length > 0 ? (
                          <span className="text-xs text-amber-700">
                            Requires: {missingDeps.join(", ")}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {mod.description ?? "Hospital module."}
                      </p>
                      {mod.requires.length > 0 && missingDeps.length === 0 ? (
                        <p className="mt-1 text-[10px] text-indigo-700">
                          Requires: {mod.requires.join(", ")}
                        </p>
                      ) : null}
                      {missingSoftDeps.length > 0 ? (
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          Works best with: {missingSoftDeps.join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <ToastViewport />
    </ToastProvider>
  );
}
