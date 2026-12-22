import type { ReactNode } from "react";

export function AuthCardHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="mb-6">
      <div className="mb-4 flex items-center gap-2 lg:hidden">
        <span className="flex size-8 items-center justify-center rounded-[4px] bg-ink text-xs font-black text-paper">
          Q
        </span>
        <span className="font-serif text-lg font-semibold">QCMS</span>
      </div>
      {eyebrow ? (
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-accent">{eyebrow}</p>
      ) : null}
      <h1 className="font-serif text-[30px] font-semibold leading-tight tracking-[-0.01em] text-ink">
        {title}
      </h1>
      {description ? <div className="mt-2 text-sm leading-relaxed text-muted">{description}</div> : null}
    </div>
  );
}

export function FieldError({ message }: { message?: string | undefined }) {
  if (!message) return null;
  return <p className="mt-1 text-xs font-medium text-reject">{message}</p>;
}
