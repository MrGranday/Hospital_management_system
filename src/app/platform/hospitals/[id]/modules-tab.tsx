"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
  }>;
}) {
  const [pending, setPending] = useState<Set<string>>(new Set());
  const { toast } = useToast();

  const toggleModule = async (moduleKey: string, currentlyEnabled: boolean) => {
    setPending((prev) => new Set([...prev, moduleKey]));
    try {
      const formData = new FormData();
      formData.append("hospitalId", hospitalId);
      formData.append("moduleKey", moduleKey);
      formData.append("enabled", String(!currentlyEnabled));

      await toggleModuleAction(formData);

      toast({
        title: "Module updated",
        description: `Module ${!currentlyEnabled ? "enabled" : "disabled"} successfully.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update module.",
        variant: "destructive",
      });
    } finally {
      setPending((prev) => {
        const next = new Set(prev);
        next.delete(moduleKey);
        return next;
      });
    }
  };

  return (
    <ToastProvider>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Modules</h2>
          <p className="text-xs text-muted-foreground">
            Enable or disable modules for this hospital. Dependencies are enforced automatically.
          </p>
        </div>

        <div className="rounded-lg border border-border p-4">
          <div className="space-y-3">
            {modules.map((mod: { key: string; name: string; description: string | undefined; enabled: boolean; requires: string[]; softRequires: string[]; sort: number; isDeferred: boolean }) => {
              const isEnabled = mod.enabled;
              const missingDeps = mod.requires.some(
                (r) => !modules.find((m) => m.key === r)?.enabled
              );
              return (
                <div
                  key={mod.key}
                  className={`rounded-lg border p-3 ${
                    isEnabled ? "bg-indigo-50 border-indigo-200" : "bg-card border-border"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Switch
                      checked={isEnabled}
                      onCheckedChange={() => toggleModule(mod.key, isEnabled)}
                      disabled={pending.has(mod.key) || missingDeps}
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium">{mod.name}</span>
                        {mod.isDeferred && (
                          <span className="text-xs text-muted-foreground uppercase tracking-wider">
                            deferred
                          </span>
                        )}
                        {missingDeps && (
                          <span className="text-xs text-amber-600">
                            Unmet dependencies: {mod.requires.join(", ")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {mod.description ?? "Core functional hospital module."}
                      </p>
                      {mod.requires.length > 0 && !missingDeps && (
                        <p className="text-[10px] text-indigo-600 mt-1">
                          Requires: {mod.requires.join(", ")}
                        </p>
                      )}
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
