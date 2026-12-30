"use client";

import { useEffect } from "react";

import { toast } from "@/hooks/use-toast";

export function notifySuccess(message: string, title = "Success") {
  toast({ title, description: message, variant: "success" });
}

export function notifyWarning(message: string, title = "Warning") {
  toast({ title, description: message, variant: "warning" });
}

export function notifyError(message: string, title = "Error") {
  toast({ title, description: message, variant: "destructive" });
}

export function useMessageToast(
  message: { type: "ok" | "err" | "warn"; text: string } | null,
) {
  useEffect(() => {
    if (!message) return;
    if (message.type === "ok") notifySuccess(message.text);
    else if (message.type === "warn") notifyWarning(message.text);
    else notifyError(message.text);
  }, [message]);
}

export function useErrorToast(error: string | null) {
  useEffect(() => {
    if (error) notifyError(error);
  }, [error]);
}
