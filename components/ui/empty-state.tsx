// One empty-state style (Task 19a): an icon, one line saying why it's empty, and at most one action.
import { IconInbox } from "@/components/ui/icons";

export function EmptyState({
  title,
  children,
  action,
  icon,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-white px-4 py-8 text-center">
      <span className="text-muted-foreground">{icon ?? <IconInbox size={24} />}</span>
      <p className="text-sm font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
