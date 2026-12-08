"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  RefreshCw,
  UserRound,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KpiCard } from "@/components/shared/ui-bits";
import {
  completeNursingTaskAction,
  createNursingTaskAction,
  getInpatientSnapshotAction,
} from "@/features/inpatient/actions";
import type {
  InpatientSnapshot,
  NursingTaskSummary,
} from "@/features/inpatient/snapshot-types";
import { NursingOperations } from "./NursingOperations";
import { useAppStore } from "@/store/app-store";

const TASK_TYPES = [
  { value: "vitals", label: "Vitals" },
  { value: "medication", label: "Medication" },
  { value: "care", label: "Care" },
  { value: "observation", label: "Observation" },
  { value: "other", label: "Other" },
] as const;

function formatDateTime(value: string | null) {
  if (!value) return "No due time";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isToday(value: string | null) {
  if (!value) return false;
  return new Date(value).toDateString() === new Date().toDateString();
}

function isPastDue(value: string | null) {
  return Boolean(value) && new Date(value ?? "").getTime() < Date.now();
}

function taskTone(task: NursingTaskSummary) {
  if (task.status === "completed") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (isPastDue(task.dueAt)) return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

export default function Nursing() {
  const { pushToast } = useAppStore();
  const [snapshot, setSnapshot] = useState<InpatientSnapshot | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "completed">("pending");
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [isPending, startTransition] = useTransition();

  const load = async () => {
    const result = await getInpatientSnapshotAction();
    if (result.ok) {
      setSnapshot(result.snapshot);
      setError("");
    } else {
      setError(result.error);
    }
  };

  useEffect(() => {
    let active = true;
    void getInpatientSnapshotAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setSnapshot(result.snapshot);
        setError("");
      } else {
        setError(result.error);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const tasks = useMemo(() => {
    const all = snapshot?.tasks ?? [];
    if (filter === "all") return all;
    return all.filter((task) => task.status === filter);
  }, [filter, snapshot]);

  const pending = (snapshot?.tasks ?? []).filter((task) => task.status === "pending");
  const completedToday = (snapshot?.tasks ?? []).filter(
    (task) => task.status === "completed" && isToday(task.completedAt),
  );
  const overdue = pending.filter((task) => isPastDue(task.dueAt));

  const submitTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const result = await createNursingTaskAction({
        admissionId: formData.get("admissionId"),
        title: formData.get("title"),
        taskType: formData.get("taskType"),
        dueAt: formData.get("dueAt"),
        notes: formData.get("notes"),
      });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setFormError("");
      form.reset();
      setCreateOpen(false);
      await load();
      pushToast({ title: "Task created", description: "The nursing task was added.", variant: "success" });
    });
  };

  const completeTask = (task: NursingTaskSummary) => {
    startTransition(async () => {
      const result = await completeNursingTaskAction({
        taskId: task.id,
        version: task.version,
      });
      if (!result.ok) {
        pushToast({ title: "Could not complete task", description: result.error, variant: "danger" });
        return;
      }
      await load();
      pushToast({ title: "Task completed", description: task.title, variant: "success" });
    });
  };

  if (error && !snapshot) {
    return (
      <Card className="p-10 text-center">
        <ClipboardList className="h-8 w-8 text-rose-500 mx-auto mb-3" />
        <p className="text-sm font-semibold text-foreground">Nursing data could not be loaded</p>
        <p className="text-sm text-muted-foreground mt-1">{error}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
            Nursing Station
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Nursing Tasks</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tasks generated from active admissions, with real completion tracking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
          <Button
            size="sm"
            className="h-9 bg-brand-600 hover:bg-brand-700"
            disabled={!snapshot?.admissions.length}
            onClick={() => {
              setFormError("");
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Task
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Pending" value={pending.length} icon={Clock} accent="amber" />
        <KpiCard label="Overdue" value={overdue.length} icon={ClipboardList} accent="rose" />
        <KpiCard label="Completed Today" value={completedToday.length} icon={CheckCircle2} accent="emerald" />
        <KpiCard
          label="Admitted Patients"
          value={snapshot?.admissions.length ?? 0}
          icon={UserRound}
          accent="brand"
        />
      </div>

      {snapshot ? (
        <NursingOperations
          snapshot={snapshot}
          admissions={snapshot.admissions}
          onSaved={load}
        />
      ) : null}

      <div className="flex items-center gap-2">
        {(["pending", "completed", "all"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize ${
              filter === item
                ? "border-brand-300 bg-brand-50 text-brand-700"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Task</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Due</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {!snapshot ? (
                <tr>
                  <td colSpan={6} className="p-3">
                    <ModuleSkeleton kind="nursing" contentOnly />
                  </td>
                </tr>
              ) : tasks.length ? (
                tasks.map((task) => (
                  <tr key={task.id} className="border-b border-border/50 last:border-0">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">{task.patientName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {task.mrn} - bed {task.bedNumber}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 max-w-[18rem]">
                      <p className="text-foreground">{task.title}</p>
                      {task.notes ? (
                        <p className="text-[11px] text-muted-foreground truncate">{task.notes}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className="capitalize">
                        {task.taskType}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {formatDateTime(task.dueAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className={`capitalize ${taskTone(task)}`}>
                        {task.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {task.status === "pending" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px]"
                          disabled={isPending}
                          onClick={() => completeTask(task)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          Complete
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(task.completedAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No {filter === "all" ? "" : filter} tasks. Admit a patient and create a task to begin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Nursing Task</DialogTitle>
            <DialogDescription>Assign a task against an active admission.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitTask} className="space-y-3">
            <div>
              <label htmlFor="task-admission" className="text-xs font-medium text-foreground">
                Admitted patient
              </label>
              <select
                id="task-admission"
                name="admissionId"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                required
              >
                {(snapshot?.admissions ?? []).map((admission) => (
                  <option key={admission.id} value={admission.id}>
                    {admission.patientName} - {admission.wardName} {admission.bedNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-title" className="text-xs font-medium text-foreground">
                Task
              </label>
              <input
                id="task-title"
                name="title"
                required
                maxLength={200}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-type" className="text-xs font-medium text-foreground">
                  Type
                </label>
                <select
                  id="task-type"
                  name="taskType"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  defaultValue="care"
                >
                  {TASK_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="task-due" className="text-xs font-medium text-foreground">
                  Due
                </label>
                <input
                  id="task-due"
                  name="dueAt"
                  type="datetime-local"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
            </div>
            <div>
              <label htmlFor="task-notes" className="text-xs font-medium text-foreground">
                Instructions
              </label>
              <textarea
                id="task-notes"
                name="notes"
                rows={3}
                maxLength={1000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Create Task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
