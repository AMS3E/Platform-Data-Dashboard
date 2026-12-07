"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff, LockKeyhole, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type InputProps = ComponentProps<typeof Input>;

/** Text input with a leading icon and an optional trailing action (sign-in and sign-up forms). */
export function IconInput({
  icon: Icon,
  action,
  className,
  ...props
}: InputProps & { icon: LucideIcon; action?: ReactNode }) {
  return (
    <div className="group relative">
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle-foreground transition-colors group-focus-within:text-primary"
      />
      <Input className={cn("h-11 rounded-lg pl-10", action && "pr-11", className)} {...props} />
      {action ? <div className="absolute inset-y-0 right-1.5 flex items-center">{action}</div> : null}
    </div>
  );
}

/**
 * Password input with a show/hide toggle. The password is hidden again when its form is submitted, so password
 * managers see a password field and nothing stays readable on screen.
 */
export function PasswordInput(props: Omit<InputProps, "type" | "ref">) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);

  return (
    <IconInput
      {...props}
      ref={ref}
      icon={LockKeyhole}
      type={visible ? "text" : "password"}
      action={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Show password"
          aria-pressed={visible}
          aria-controls={props.id}
          onClick={() => setVisible((shown) => !shown)}
          className="rounded-md"
        >
          {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </Button>
      }
    />
  );
}

/** Full-width blue-to-violet submit button. White text stays at 5.2:1 or more on every part of the gradient. */
export function SubmitButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="submit"
      size="lg"
      className={cn(
        "h-11 w-full rounded-lg bg-linear-to-r from-blue-600 to-violet-600 text-[15px] font-semibold text-white",
        "shadow-lg shadow-violet-950/40 transition-shadow hover:shadow-violet-600/30",
        className,
      )}
      {...props}
    />
  );
}
