"use client";

"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface TabsProps {
  children: React.ReactNode;
  defaultValue?: string;
  className?: string;
}

interface TabsListProps {
  children: React.ReactNode;
  className?: string;
}

interface TabsTriggerProps {
  children: React.ReactNode;
  value: string;
  className?: string;
}

interface TabsContentProps {
  children: React.ReactNode;
  value: string;
  className?: string;
}

const TabsContext = React.createContext<{ value: string; onValueChange: (v: string) => void }>({
  value: "",
  onValueChange: () => {},
});

function Tabs({ children, defaultValue, className }: TabsProps) {
  const [value, setValue] = React.useState(defaultValue ?? "");
  return (
    <TabsContext.Provider value={{ value, onValueChange: setValue }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
}

Tabs.displayName = "Tabs";

function TabsList({ children, className }: TabsListProps) {
  return (
    <div className={cn("flex flex-wrap gap-1 border-b", className)}>
      {children}
    </div>
  );
}

TabsList.displayName = "TabsList";

function TabsTrigger({ children, value, className }: TabsTriggerProps) {
  const context = React.useContext(TabsContext);
  const active = context.value === value;
  return (
    <button
      onClick={() => context.onValueChange(value)}
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground hover:bg-muted",
        className
      )}
    >
      {children}
    </button>
  );
}

TabsTrigger.displayName = "TabsTrigger";

function TabsContent({ children, value, className }: TabsContentProps) {
  const context = React.useContext(TabsContext);
  const active = context.value === value;
  return active ? (
    <div className={cn("mt-6", className)}>{children}</div>
  ) : null;
}

TabsContent.displayName = "TabsContent";

export { Tabs, TabsList, TabsTrigger, TabsContent };
