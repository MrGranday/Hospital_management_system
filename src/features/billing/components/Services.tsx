"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search, Tags, History } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ServiceUi, ServicePriceHistoryUi } from "@/features/billing/billing-types";
import { createServiceForUi, listServicePriceHistoryForUi, listServicesForUi, updateServiceForUi } from "@/features/billing/ui-actions";
import { formatMoney, minorUnitsPerMajor } from "@/lib/money";
import { useAppStore } from "@/store/app-store";

const CATEGORY_OPTIONS = [
  { value: "consultation", label: "Consultation" },
  { value: "lab", label: "Laboratory" },
  { value: "imaging", label: "Imaging" },
  { value: "procedure", label: "Procedure" },
  { value: "bed", label: "Bed" },
  { value: "medicine", label: "Medicine" },
  { value: "other", label: "Other" },
] as const;

type ServiceForm = {
  id: string | null;
  version: number;
  code: string;
  name: string;
  description: string;
  department: string;
  category: string;
  price: string;
  currency: string;
  isActive: boolean;
  isTaxable: boolean;
};

const getDefaultForm = (currency: string): ServiceForm => ({
  id: null,
  version: 0,
  code: "",
  name: "",
  description: "",
  department: "",
  category: "consultation",
  price: "0",
  currency,
  isActive: true,
  isTaxable: false,
});

export default function Services() {
  const currency = useAppStore((s) => s.currency);
  const [services, setServices] = useState<ServiceUi[]>([]);
  const [query, setQuery] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [canCreate, setCanCreate] = useState(false);
  const [canUpdate, setCanUpdate] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<ServiceForm>(getDefaultForm(currency));
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [selectedServiceForHistory, setSelectedServiceForHistory] = useState<ServiceUi | null>(null);
  const [priceHistory, setPriceHistory] = useState<ServicePriceHistoryUi[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      const result = await listServicesForUi({ query, includeInactive });
      if (!active) return;
      if (!result.ok) {
        setError(result.error);
        setServices([]);
      } else {
        setError("");
        setServices(result.services);
        setCanCreate(result.canCreate);
        setCanUpdate(result.canUpdate);
      }
      setLoading(false);
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, includeInactive]);

  const stats = useMemo(() => {
    const active = services.filter((service) => service.isActive).length;
    const taxable = services.filter((service) => service.isTaxable).length;
    return { total: services.length, active, taxable };
  }, [services]);

  const openCreate = () => {
    setForm(getDefaultForm(currency));
    setFormError("");
    setDialogOpen(true);
  };

  const openHistory = async (service: ServiceUi) => {
    setSelectedServiceForHistory(service);
    setHistoryLoading(true);
    const result = await listServicePriceHistoryForUi({ serviceId: service.id });
    if (result.ok) {
      setPriceHistory(result.history);
    }
    setHistoryLoading(false);
    setHistoryDialogOpen(true);
  };

  const openEdit = (service: ServiceUi) => {
    const factor = minorUnitsPerMajor(service.currency);
    setForm({
      id: service.id,
      version: service.version,
      code: service.code,
      name: service.name,
      description: service.description ?? "",
      department: service.department ?? "",
      category: service.category ?? "other",
      price: String(service.unitPriceMinor / factor),
      currency: service.currency,
      isActive: service.isActive,
      isTaxable: service.isTaxable,
    });
    setFormError("");
    setDialogOpen(true);
  };

  const submit = async () => {
    setSaving(true);
    setFormError("");
    const priceMinor = Math.round(Number(form.price || "0") * minorUnitsPerMajor(form.currency));
    const payload = {
      code: form.code,
      name: form.name,
      description: form.description,
      department: form.department,
      category: form.category,
      unitPriceMinor: priceMinor,
      currency: form.currency,
      isActive: form.isActive,
      isTaxable: form.isTaxable,
    };
    const result = form.id
      ? await updateServiceForUi({ ...payload, id: form.id, version: form.version })
      : await createServiceForUi(payload);
    setSaving(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setDialogOpen(false);
    setQuery((value) => value);
    const refreshed = await listServicesForUi({ query, includeInactive });
    if (refreshed.ok) {
      setServices(refreshed.services);
      setCanCreate(refreshed.canCreate);
      setCanUpdate(refreshed.canUpdate);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Services & Pricing</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage billable services, departments and prices. Price changes are audited.
          </p>
        </div>
        {canCreate && (
          <Button onClick={openCreate} className="gap-2">
            <Plus className="size-4" />
            Add Service
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Services</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Active</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{stats.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Taxable</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{stats.taxable}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Tags className="size-4" />
                Service catalogue
              </CardTitle>
              <CardDescription>Search by name, code or department.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={includeInactive} onCheckedChange={setIncludeInactive} />
                Include inactive
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search services"
                  className="pl-9 w-full sm:w-64"
                  aria-label="Search services"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {error && <p className="text-sm text-destructive mb-4">{error}</p>}
          {loading ? (
            <p className="text-sm text-muted-foreground py-10 text-center">Loading services...</p>
          ) : services.length === 0 ? (
            <div className="text-center py-12">
              <Tags className="size-10 mx-auto text-muted-foreground/50" />
              <p className="font-medium mt-3">No services found</p>
              <p className="text-sm text-muted-foreground mt-1">
                Add a service to start billing consultations, procedures and medicines.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-3 pr-4 font-medium">Service</th>
                    <th className="py-3 pr-4 font-medium">Category</th>
                    <th className="py-3 pr-4 font-medium">Department</th>
                    <th className="py-3 pr-4 font-medium text-right">Price</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((service) => (
                    <tr key={service.id} className="border-b border-border/60 last:border-0">
                      <td className="py-3 pr-4">
                        <p className="font-medium">{service.name}</p>
                        <p className="text-xs text-muted-foreground">{service.code}</p>
                      </td>
                      <td className="py-3 pr-4 capitalize">{service.category ?? "other"}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{service.department ?? "—"}</td>
                      <td className="py-3 pr-4 text-right font-semibold tabular-nums">
                        {formatMoney({ amountMinor: service.unitPriceMinor, currency: service.currency })}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={service.isActive ? "default" : "secondary"}>
                            {service.isActive ? "Active" : "Inactive"}
                          </Badge>
                          {service.isTaxable && <Badge variant="outline">Taxable</Badge>}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canUpdate && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(service)} className="gap-1.5">
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => openHistory(service)} className="gap-1.5">
                            <History className="size-3.5" />
                            History
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Price History</DialogTitle>
            <DialogDescription>
              {selectedServiceForHistory
                ? `Price changes for ${selectedServiceForHistory.name} (${selectedServiceForHistory.code})`
                : "Select a service to view price history"}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            {historyLoading ? (
              <p className="text-sm text-muted-foreground py-10 text-center">Loading price history...</p>
            ) : priceHistory.length === 0 ? (
              <div className="text-center py-12">
                <History className="size-10 mx-auto text-muted-foreground/50" />
                <p className="font-medium mt-3">No price history</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Price history will appear when the service price is changed.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-3 pr-4 font-medium">Date</th>
                      <th className="py-3 pr-4 font-medium text-right">Old Price</th>
                      <th className="py-3 pr-4 font-medium text-right">New Price</th>
                      <th className="py-3 pr-4 font-medium">Changed By</th>
                      <th className="py-3 pr-4 font-medium">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priceHistory.map((entry) => (
                      <tr key={entry.id} className="border-b border-border/60 last:border-0">
                        <td className="py-3 pr-4">
                          <p className="text-xs text-muted-foreground">{new Date(entry.changedAt).toLocaleDateString()}</p>
                          <p className="text-xs text-muted-foreground">{new Date(entry.changedAt).toLocaleTimeString()}</p>
                        </td>
                        <td className="py-3 pr-4 text-right font-medium">
                          {formatMoney({ amountMinor: entry.oldPriceMinor, currency: entry.currency })}
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold text-brand-600">
                          {formatMoney({ amountMinor: entry.newPriceMinor, currency: entry.currency })}
                        </td>
                        <td className="py-3 pr-4 text-muted-foreground">{entry.changedBy ?? "—"}</td>
                        <td className="py-3 pr-4 text-muted-foreground">{entry.reason ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit service" : "Add service"}</DialogTitle>
            <DialogDescription>
              {form.id ? "Price changes are recorded in the service price history." : "Create a billable service for the hospital."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="service-code">Code</Label>
                <Input
                  id="service-code"
                  value={form.code}
                  disabled={Boolean(form.id)}
                  onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))}
                  placeholder="CONS-01"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="service-category">Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(value) => setForm((current) => ({ ...current, category: value }))}
                >
                  <SelectTrigger id="service-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-name">Name</Label>
              <Input
                id="service-name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="General consultation"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="service-department">Department</Label>
                <Input
                  id="service-department"
                  value={form.department}
                  onChange={(event) => setForm((current) => ({ ...current, department: event.target.value }))}
                  placeholder="Outpatient"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="service-currency">Currency</Label>
                <Input
                  id="service-currency"
                  value={form.currency}
                  maxLength={3}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, currency: event.target.value.toUpperCase() }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="service-price">Price</Label>
                <Input
                  id="service-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                />
              </div>
              <div className="flex flex-col justify-end gap-3">
                <label className="flex items-center justify-between gap-3 text-sm">
                  Active
                  <Switch
                    checked={form.isActive}
                    onCheckedChange={(checked) => setForm((current) => ({ ...current, isActive: checked }))}
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  Taxable
                  <Switch
                    checked={form.isTaxable}
                    onCheckedChange={(checked) => setForm((current) => ({ ...current, isTaxable: checked }))}
                  />
                </label>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-description">Description</Label>
              <Textarea
                id="service-description"
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Optional details shown on invoices"
                rows={3}
              />
            </div>
            {formError && <p className="text-sm text-destructive">{formError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? "Saving..." : form.id ? "Save changes" : "Create service"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
