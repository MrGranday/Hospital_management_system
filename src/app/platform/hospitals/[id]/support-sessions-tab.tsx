"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ToastProvider, ToastViewport } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { startSupportSessionAction } from "@/app/platform/hospitals/support-session-actions";

export default function HospitalSupportSessionsTab({
  hospitalId,
}: {
  hospitalId: string;
}) {
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<"view" | "act">("view");
  const [reason, setReason] = useState("");
  const { toast } = useToast();

  const startSession = async (formData: FormData) => {
    setPending(true);
    try {
      const result = await startSupportSessionAction(formData);
      if (!result.ok) {
        toast({
          title: "Error",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: result.status === "active" ? "Support session started" : "Support session requested",
        description:
          result.status === "active"
            ? "A time-limited, audited view session is active for 60 minutes."
            : "Act mode needs approval from the hospital administrator.",
      });
      setReason("");
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to start support session.",
        variant: "destructive",
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <ToastProvider>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Support Sessions</h2>
          <p className="text-xs text-muted-foreground">
            Audited, time-limited access into this hospital. Requires MFA and a mandatory reason.
          </p>
        </div>

        <form action={startSession} className="space-y-4">
          <div className="rounded-lg border border-border p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">
              Start Support Session
            </h3>
            <div className="space-y-2">
              <Label htmlFor="mode">Session mode</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("view")}
                  className={`px-3 py-2 rounded-lg border text-sm transition-colors ${
                    mode === "view"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-background text-foreground border-input hover:bg-accent"
                  }`}
                >
                  View only
                </button>
                <button
                  type="button"
                  onClick={() => setMode("act")}
                  className={`px-3 py-2 rounded-lg border text-sm transition-colors ${
                    mode === "act"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-background text-foreground border-input hover:bg-accent"
                  }`}
                >
                  Act (make changes)
                </button>
              </div>
              <input type="hidden" name="mode" value={mode} />
              <input type="hidden" name="hospitalId" value={hospitalId} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reason">Reason (mandatory)</Label>
              <Textarea
                id="reason"
                name="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe why you need access to this hospital..."
                className="min-h-[80px]"
                required
                minLength={20}
              />
              <p className="text-xs text-muted-foreground">
                Minimum 20 characters. This session will be audited and visible to the hospital
                administrator.
              </p>
            </div>
            <Button type="submit" disabled={pending || reason.length < 20}>
              {pending ? "Starting..." : "Start Session"}
            </Button>
          </div>
        </form>

        <Separator />

        <div className="rounded-lg border border-border p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">
            Session History
          </h3>
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">When</th>
                  <th className="px-4 py-2">Mode</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-border">
                  <td className="px-4 py-3 text-xs text-muted-foreground">—</td>
                  <td className="px-4 py-3 text-xs">—</td>
                  <td className="px-4 py-3 text-xs">—</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    No support sessions yet.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <ToastViewport />
    </ToastProvider>
  );
}
