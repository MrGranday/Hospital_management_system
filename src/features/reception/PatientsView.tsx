"use client";

import { useState, useTransition } from "react";

import {
  registerPatientAction,
  searchPatientsAction,
  updatePatientAction,
} from "@/app/app/reception-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type { PatientRow } from "@/server/hospital/reception";

export function PatientsView({ initialPatients }: { initialPatients: PatientRow[] }) {
  const [patients, setPatients] = useState<PatientRow[]>(initialPatients);
  const [query, setQuery] = useState("");
  const [sex, setSex] = useState<"male" | "female">("male");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSex, setEditSex] = useState<"male" | "female">("male");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);

  function handleSearch(nextQuery: string) {
    setQuery(nextQuery);
    startTransition(async () => {
      const rows = await searchPatientsAction(nextQuery);
      setPatients(rows);
    });
  }

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Patients</span>
            </div>
            <h1 className="hero-title">Patients</h1>
            <p className="hero-subtitle">Search first by name, phone, or Patient ID. Register only if not found.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline">
              Register Patient
            </Button>
          </div>
        </div>
      </section>
      {message ? (
        <div
          role="alert"
          className={`rounded-md border p-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {message.text}
        </div>
      ) : null}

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
              patients.map((p) =>
                editingId === p.id ? (
                  <form
                    key={p.id}
                    action={(fd) => {
                      setMessage(null);
                      startTransition(async () => {
                        const res = await updatePatientAction(fd);
                        if (!res.ok) {
                          setMessage({ type: "err", text: res.error });
                        } else {
                          setPatients((prev) =>
                            prev.map((row) => (row.id === res.patient.id ? res.patient : row)),
                          );
                          setEditingId(null);
                          setMessage({
                            type: "ok",
                            text: `Updated ${res.patient.full_name} (${res.patient.mrn}).`,
                          });
                        }
                      });
                    }}
                    className="rounded-md border border-primary bg-primary/5 p-4 space-y-3"
                  >
                    <input type="hidden" name="patientId" value={p.id} />
                    <input type="hidden" name="sex" value={editSex} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor={`edit-fullName-${p.id}`}>
                          Full Name *
                        </Label>
                        <Input
                          id={`edit-fullName-${p.id}`}
                          name="fullName"
                          defaultValue={p.full_name}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor={`edit-fatherName-${p.id}`}>
                          Father&apos;s Name
                        </Label>
                        <Input
                          id={`edit-fatherName-${p.id}`}
                          name="fatherName"
                          defaultValue={p.father_name}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor={`edit-phone-${p.id}`}>
                          Phone
                        </Label>
                        <Input id={`edit-phone-${p.id}`} name="phone" defaultValue={p.phone} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor={`edit-ageYears-${p.id}`}>
                          Age (years) *
                        </Label>
                        <Input
                          id={`edit-ageYears-${p.id}`}
                          name="ageYears"
                          type="number"
                          min={0}
                          max={150}
                          defaultValue={p.age_years}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Sex *</Label>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={editSex === "male" ? "default" : "outline"}
                            onClick={() => setEditSex("male")}
                          >
                            Male
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={editSex === "female" ? "default" : "outline"}
                            onClick={() => setEditSex("female")}
                          >
                            Female
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs" htmlFor={`edit-address-${p.id}`}>
                          Address (optional)
                        </Label>
                        <Input id={`edit-address-${p.id}`} name="address" defaultValue={p.address} />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" size="sm" disabled={pending}>
                        Save Changes
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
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
                        Phone: {p.phone || "—"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => {
                        setMessage(null);
                        setEditSex(p.sex === "female" ? "female" : "male");
                        setEditingId(p.id);
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                ),
              )
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Register New Patient</CardTitle>
        </CardHeader>
        <CardContent>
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
