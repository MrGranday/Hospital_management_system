import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <section className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div className="min-w-0 max-w-3xl space-y-2">
        <div className="flex items-center gap-2.5">
          <span className="h-px w-6 shrink-0 bg-clay" aria-hidden="true" />
          <h1 className="text-[1.75rem] font-semibold leading-[1.05] tracking-[-0.045em] text-foreground md:text-[2rem]">
            {title}
          </h1>
        </div>
        {description ? (
          <p className="max-w-2xl pl-[34px] text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </section>
  );
}
