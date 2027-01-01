"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "radix-ui";
import { motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { fieldPlaceholderHintClassName, inputBaseClassName } from "./input";

const SelectOpenContext = React.createContext(false);

// Keep menus clear of the sticky top bar (56px) and the screen edges.
const DEFAULT_COLLISION_PADDING = { top: 68, bottom: 10, left: 10, right: 10 };

function Select({
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen ?? false);
  const isOpen = open ?? internalOpen;
  return (
    <SelectOpenContext.Provider value={isOpen}>
      <SelectPrimitive.Root
        {...props}
        open={isOpen}
        onOpenChange={(next) => {
          if (open === undefined) setInternalOpen(next);
          onOpenChange?.(next);
        }}
      />
    </SelectOpenContext.Provider>
  );
}

const SelectGroup = SelectPrimitive.Group;

function SelectValue({
  placeholder,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return (
    <>
      <SelectPrimitive.Value placeholder={placeholder} {...props} />
      {placeholder ? (
        <span
          aria-hidden
          className={cn(
            fieldPlaceholderHintClassName,
            "group-data-[placeholder]:hidden group-data-[disabled]:hidden",
          )}
        >
          {placeholder}
        </span>
      ) : null}
    </>
  );
}

function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        inputBaseClassName,
        "group relative items-center justify-between gap-2 text-left font-normal data-[placeholder]:text-muted [&>span]:truncate",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="size-4 shrink-0 text-accent transition-transform duration-200 data-[state=open]:rotate-180" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  position = "popper",
  avoidCollisions = true,
  collisionPadding = DEFAULT_COLLISION_PADDING,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  const open = React.useContext(SelectOpenContext);
  // Keep the menu mounted during its close animation, then swap back to the hidden items.
  const [wasOpen, setWasOpen] = React.useState(open);
  const [keepMounted, setKeepMounted] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setKeepMounted(true);
  }

  if (!open && !keepMounted) {
    // Radix mounts only the items in a hidden fragment while closed, so the trigger shows the selected label.
    return (
      <SelectPrimitive.Content
        {...props}
        position={position}
        avoidCollisions={avoidCollisions}
        collisionPadding={collisionPadding}
        sideOffset={5}
      >
        {children}
      </SelectPrimitive.Content>
    );
  }
  return (
    <SelectPrimitive.Portal forceMount>
      <SelectPrimitive.Content
        forceMount
        asChild
        position={position}
        avoidCollisions={avoidCollisions}
        collisionPadding={collisionPadding}
        sideOffset={5}
        {...props}
      >
        <motion.div
          initial={{ opacity: 0, y: -4, scale: 0.98 }}
          animate={open ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          onAnimationComplete={() => {
            if (!open) setKeepMounted(false);
          }}
          className={cn(
            "relative z-[70] max-h-[min(22rem,var(--radix-select-content-available-height))] w-full min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[10px] border border-line bg-white text-ink shadow-hard-lg",
            !open && "pointer-events-none!",
            className,
          )}
        >
          <SelectPrimitive.Viewport className="max-h-[inherit] overflow-y-auto p-1">
            {children}
          </SelectPrimitive.Viewport>
        </motion.div>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      className={cn("px-2 py-1.5 text-[10px] font-bold uppercase tracking-[0.09em] text-muted", className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "relative flex w-full cursor-default select-none items-center rounded-[8px] py-2 pr-8 pl-2 text-sm outline-none transition-colors focus:bg-accent-soft focus:text-accent-strong data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="size-3.5 text-accent" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return <SelectPrimitive.Separator className={cn("-mx-1 my-1 h-px bg-line", className)} {...props} />;
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
};
