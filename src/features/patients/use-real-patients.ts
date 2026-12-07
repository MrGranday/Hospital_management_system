"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { listPatientsForUi } from "@/features/patients/ui-actions";
import { useAppStore } from "@/store/app-store";

export function useRealPatients(enabled: boolean): void {
  const setRealPatients = useAppStore((state) => state.setRealPatients);
  const pushToast = useAppStore((state) => state.pushToast);
  const patientsVersion = useAppStore((state) => state.patientsVersion);

  const { data, isError } = useQuery({
    queryKey: ["patients", "initial-page", patientsVersion],
    queryFn: () => listPatientsForUi(),
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!data) return;
    if (data.ok) {
      setRealPatients(data.patients, data.nextCursor);
    } else {
      pushToast({
        title: "Could not load patients",
        description: data.error,
        variant: "danger",
      });
    }
  }, [data, setRealPatients, pushToast]);

  useEffect(() => {
    if (!isError) return;
    pushToast({
      title: "Could not load patients",
      description: "Check your connection and try again.",
      variant: "danger",
    });
  }, [isError, pushToast]);
}
