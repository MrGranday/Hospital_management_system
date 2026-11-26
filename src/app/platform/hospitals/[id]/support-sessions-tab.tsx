"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ToastProvider, ToastViewport } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import {
  endSupportSessionAction,
  startSupportSessionAction,
} from "@/app/platform/hospitals/support-session-actions";

type SupportSessionRow = {
  id: string;
  mode: "view" | "act";
  status: "requested" | "approved" | "active" | "denied" | "ended" | "expired";
  reason: string;
  requested_at: string;
  starts_at: string | null;
  expires_at: string;
  ended_at: string | null;
  super_admin_name: string;
};

function formatTimestamp(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function HospitalSupportSessionsTab({
  hospitalId,
  sessions,
}: {
  hospitalId: string;
  sessions: SupportSessionRow[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [endingId, setEndingId] = useState<string | null>(null);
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
      router.refresh();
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

  const endSession = async (sessionId: string) => {
    setEndingId(sessionId);
    try {
      const formData = new FormData();
      formData.set("hospitalId", hospitalId);
      formData.set("sessionId", sessionId);
      const result = await endSupportSessionAction(formData);
      if (!result.ok) {
        toast({
          title: "Error",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Support session ended",
        description: "The session can no longer be used to access this hospital.",
      });
      router.refresh();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to end the support session.",
        variant: "destructive",
      });
    } finally {
      setEndingId(null);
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
          {sessions.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No support sessions have been requested for this hospital.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">Requested</th>
                    <th className="px-4 py-2">Requested by</th>
                    <th className="px-4 py-2">Mode</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Reason</th>
                    <th className="px-4 py-2">Expires</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((session) => {
                    const canEnd =
                      session.status === "requested" ||
                      session.status === "approved" ||
                      session.status === "active";
                    return (
                      <tr key={session.id} className="border-t border-border">
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatTimestamp(session.requested_at)}
                        </td>
                        <td className="px-4 py-3 text-xs">{session.super_admin_name}</td>
                        <td className="px-4 py-3 text-xs capitalize">{session.mode}</td>
                        <td className="px-4 py-3 text-xs">
                          <span className="inline-flex rounded-full border border-border bg-muted px-2 py-0.5 capitalize">
                            {session.status}
                          </span>
                        </td>
                        <td className="max-w-xs px-4 py-3 text-xs text-muted-foreground">
                          <span className="line-clamp-2">{session.reason}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatTimestamp(session.expires_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canEnd ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={endingId === session.id}
                              onClick={() => endSession(session.id)}
                            >
                              {endingId === session.id ? "Ending..." : "End session"}
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <ToastViewport />
    </ToastProvider>
  );
}
