"use client";

import { useState, useTransition } from "react";

import { registerPatientAction, searchPatientsAction } from "@/app/app/reception-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PatientRow } from "@/server/hospital/reception";

export function PatientsView({ initialPatients }: { initialPatients: PatientRow[] }) {
  const [patients, setPatients] = useState<PatientRow[]>(initialPatients);
  const [query, setQuery] = useState("");
  const [sex, setSex] = useState<"male" | "female">("male");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function handleSearch(nextQuery: string) {
    setQuery(nextQuery);
    startTransition(async () => {
      const rows = await searchPatientsAction(nextQuery);
      setPatients(rows);
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Patients</h1>
        <p className="text-sm text-muted-foreground">
          Search first by name, phone, or Patient ID. Register only if not found.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Search Patient</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search by name, phone number, or Patient ID (e.g. P-1001)..."
          />

          <div className="space-y-2">
            {patients.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No matching patients found. Register below.
              </p>
            ) : (
              patients.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"
                >
                  <div>
                    <span className="font-semibold">{p.full_name}</span>
                    {p.father_name ? (
                      <span className="text-muted-foreground"> (Father: {p.father_name})</span>
                    ) : null}
                    <div className="text-xs text-muted-foreground">
                      ID: <span className="font-mono font-semibold">{p.mrn}</span> · Age:{" "}
                      {p.age_years} ·{" "}
                      {p.sex === "female" ? "Female" : p.sex === "male" ? "Male" : p.sex} ·
                      Phone:{" "}
                      {p.phone || "—"}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Register New Patient</CardTitle>
        </CardHeader>
        <CardContent>
          {message ? (
            <div
              role="alert"
              className={`mb-4 rounded-md border p-3 text-sm ${
                message.type === "ok"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {message.text}
            </div>
          ) : null}

          <form
            action={(fd) => {
              setMessage(null);
              startTransition(async () => {
                const res = await registerPatientAction(fd);
                if (!res.ok) {
                  setMessage({ type: "err", text: res.error });
                } else {
                  setMessage({
                    type: "ok",
                    text: `Registered ${res.patient.full_name} (${res.patient.mrn}).`,
                  });
                  setPatients((prev) => [res.patient, ...prev]);
                }
              });
            }}
            className="space-y-4"
          >
            <input type="hidden" name="sex" value={sex} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name *</Label>
                <Input id="fullName" name="fullName" required placeholder="Ahmad" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fatherName">Father&apos;s Name</Label>
                <Input id="fatherName" name="fatherName" placeholder="Mahmood" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" name="phone" placeholder="0700200001" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ageYears">Age (years) *</Label>
                <Input id="ageYears" name="ageYears" type="number" min={0} max={150} required />
              </div>
              <div className="space-y-1.5">
                <Label>Sex *</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={sex === "male" ? "default" : "outline"}
                    onClick={() => setSex("male")}
                  >
                    Male
                  </Button>
                  <Button
                    type="button"
                    variant={sex === "female" ? "default" : "outline"}
                    onClick={() => setSex("female")}
                  >
                    Female
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="address">Address (optional)</Label>
                <Input id="address" name="address" placeholder="Karte 4, Kabul" />
              </div>
            </div>

            <Button type="submit" disabled={pending}>
              {pending ? "Registering..." : "Register Patient"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
