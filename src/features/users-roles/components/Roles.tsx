"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, Loader2, Plus, Shield, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PermissionOption, RoleCatalog, RoleSummary } from "@/lib/roles/types";

import {
  createRoleAction,
  createRoleFromTemplateAction,
  loadRoleCatalogAction,
} from "../actions";

type CatalogState = { ok: true; catalog: RoleCatalog } | { ok: false; error: string };

export default function Roles({ canManage }: { canManage: boolean }) {
  const [catalog, setCatalog] = useState<RoleCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"roles" | "create">("roles");
  const [pending, startTransition] = useTransition();

  const loadCatalog = () => {
    startTransition(async () => {
      const result = await loadRoleCatalogAction();
      if (result.ok) {
        setCatalog(result.catalog);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  };

  useEffect(() => {
    let active = true;
    void loadRoleCatalogAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setCatalog(result.catalog);
        setError(null);
      } else {
        setError(result.error);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const createFromTemplate = (templateKey: string) => {
    startTransition(async () => {
      const result = await createRoleFromTemplateAction(templateKey);
      if (result.ok) {
        setCatalog(result.catalog);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  };

  if (!catalog) {
    return (
      <div className="space-y-6">
        <Header />
        <Card className="rounded-xl border-border/60 p-8 text-center">
          {error ? (
            <>
              <p className="text-sm text-destructive">{error}</p>
              <Button className="mt-4" variant="outline" onClick={loadCatalog} disabled={pending}>
                {pending ? "Loading..." : "Try again"}
              </Button>
            </>
          ) : (
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading roles...
            </p>
          )}
        </Card>
      </div>
    );
  }

  const existingKeys = new Set(catalog.roles.map((role) => role.key));

  return (
    <div className="space-y-6">
      <Header />

      <Card className="overflow-hidden rounded-xl border-border/60 shadow-soft">
        <div className="flex items-center gap-1 border-b border-border p-2">
          <button
            onClick={() => setTab("roles")}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
              tab === "roles"
                ? "bg-brand-50 text-brand-700"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            }`}
          >
            <Shield className="h-4 w-4" /> Hospital roles
          </button>
          {canManage ? (
            <button
              onClick={() => setTab("create")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                tab === "create"
                  ? "bg-brand-50 text-brand-700"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              <Plus className="h-4 w-4" /> Create role
            </button>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="border-b border-border bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {tab === "create" && canManage ? (
          <CreateRolePanel
            catalog={catalog}
            onCreated={(next) => {
              setCatalog(next);
              setError(null);
              setTab("roles");
            }}
            onError={setError}
          />
        ) : (
          <div className="space-y-8 p-4">
            <section className="space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Active roles</h2>
                <p className="text-xs text-muted-foreground">
                  {catalog.roles.length} role(s) available to staff at this hospital.
                </p>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {catalog.roles.map((role) => (
                  <RoleCard key={role.id} role={role} labels={catalog.permissionLabels} />
                ))}
              </div>
            </section>

            {canManage ? (
              <section className="space-y-3">
                <div>
                  <h2 className="text-sm font-semibold">Templates</h2>
                  <p className="text-xs text-muted-foreground">
                    Create a hospital role from a template. Only permissions for enabled modules
                    are copied.
                  </p>
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  {catalog.templates.map((template) => {
                    const created = existingKeys.has(template.key);
                    return (
                      <Card key={template.id} className="rounded-xl border-border/60 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">{template.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {template.permissionKeys.length} permission(s)
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant={created ? "outline" : "default"}
                            disabled={created || pending}
                            onClick={() => createFromTemplate(template.key)}
                          >
                            {created ? (
                              <>
                                <Check className="mr-1.5 h-3.5 w-3.5" /> Created
                              </>
                            ) : pending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              "Create role"
                            )}
                          </Button>
                        </div>
                        <PermissionChips
                          keys={template.permissionKeys}
                          labels={catalog.permissionLabels}
                          limit={5}
                        />
                      </Card>
                    );
                  })}
                  {catalog.templates.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No templates are available for the enabled modules.
                    </p>
                  ) : null}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </Card>
    </div>
  );
}

function Header() {
  return (
    <div>
      <span className="text-xs font-medium uppercase tracking-wider text-brand-600">Security</span>
      <h1 className="text-2xl font-bold tracking-tight text-foreground">Roles &amp; Permissions</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Roles are limited to this hospital and the modules it has enabled.
      </p>
    </div>
  );
}

function RoleCard({
  role,
  labels,
}: {
  role: RoleSummary;
  labels: Record<string, string>;
}) {
  return (
    <Card className="rounded-xl border-border/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold">{role.name}</p>
            <Badge variant="outline" className="text-[10px]">
              {role.isSystem ? "System" : "Custom"}
            </Badge>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{role.key}</p>
          {role.description ? (
            <p className="mt-2 text-xs text-muted-foreground">{role.description}</p>
          ) : null}
        </div>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Users className="h-3.5 w-3.5" /> {role.permissionKeys.length}
        </span>
      </div>
      <PermissionChips keys={role.permissionKeys} labels={labels} limit={6} />
    </Card>
  );
}

function PermissionChips({
  keys,
  labels,
  limit,
}: {
  keys: string[];
  labels: Record<string, string>;
  limit: number;
}) {
  const visible = keys.slice(0, limit);
  const remaining = keys.length - visible.length;

  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {visible.map((key) => (
        <span
          key={key}
          className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
        >
          {labels[key] ?? key}
        </span>
      ))}
      {remaining > 0 ? (
        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
          +{remaining} more
        </span>
      ) : null}
    </div>
  );
}

function CreateRolePanel({
  catalog,
  onCreated,
  onError,
}: {
  catalog: RoleCatalog;
  onCreated: (catalog: RoleCatalog) => void;
  onError: (error: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const byModule = new Map<string, PermissionOption[]>();
    for (const permission of catalog.permissions) {
      const items = byModule.get(permission.module) ?? [];
      items.push(permission);
      byModule.set(permission.module, items);
    }
    return [...byModule.entries()]
      .map(([module, permissions]) => ({
        module,
        label: permissions[0]?.moduleLabel ?? module,
        permissions,
      }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }, [catalog.permissions]);

  const toggle = (key: string) => {
    setSelected((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const submit = () => {
    startTransition(async () => {
      const result: CatalogState = await createRoleAction({
        name,
        description: description.trim() || undefined,
        permissionKeys: selected,
      });
      if (result.ok) {
        setName("");
        setDescription("");
        setSelected([]);
        onCreated(result.catalog);
      } else {
        onError(result.error);
      }
    });
  };

  return (
    <div className="space-y-5 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="roleName">Role name</Label>
          <Input
            id="roleName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Finance Manager"
            maxLength={80}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="roleDescription">Description (optional)</Label>
          <Input
            id="roleDescription"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What this role can do"
            maxLength={240}
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Permissions</h2>
          <span className="text-xs text-muted-foreground">{selected.length} selected</span>
        </div>
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No permissions are available for the enabled modules.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {groups.map((group) => (
              <div key={group.module} className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </p>
                <div className="mt-2 space-y-1.5">
                  {group.permissions.map((permission) => (
                    <label
                      key={permission.key}
                      className="flex cursor-pointer items-start gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-input"
                        checked={selected.includes(permission.key)}
                        onChange={() => toggle(permission.key)}
                      />
                      <span>
                        <span className="block">{permission.label}</span>
                        <span className="block font-mono text-[10px] text-muted-foreground">
                          {permission.key}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Button onClick={submit} disabled={pending || !name.trim() || selected.length === 0}>
        {pending ? (
          <>
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Creating...
          </>
        ) : (
          "Create role"
        )}
      </Button>
    </div>
  );
}
