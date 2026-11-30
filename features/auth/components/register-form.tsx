"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { errorMessage, fieldErrors } from "@/lib/problem";
import { useRegisterMutation } from "../api/auth-api";
import { registerSchema, validate } from "../schemas";

export function RegisterForm() {
  const router = useRouter();
  const [register, { isLoading, error }] = useRegisterMutation();
  const [values, setValues] = useState({ displayName: "", email: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const serverErrors = fieldErrors(error);

  function set(field: keyof typeof values) {
    return (value: string) => setValues((v) => ({ ...v, [field]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validate(registerSchema, { ...values, email: values.email.trim() });
    if (!result.success) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    try {
      await register({
        email: result.data.email,
        displayName: result.data.displayName,
        password: result.data.password,
      }).unwrap();
      // Cache Components keeps visited pages mounted (hidden) for back/forward navigation:
      // clear the submitted values so no password stays in the hidden form.
      setValues({ displayName: "", email: "", password: "", confirmPassword: "" });
      router.replace("/login?registered=1");
    } catch {
      /* shown below */
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div aria-live="assertive">
        {error ? <Alert variant="destructive"><AlertDescription>{errorMessage(error, "Registration failed. Please try again.")}</AlertDescription></Alert> : null}
      </div>
      <Field label="Name" error={errors.displayName ?? serverErrors.displayName}>
        {(p) => (
          <Input {...p} name="displayName" autoComplete="name" value={values.displayName} onChange={(e) => set("displayName")(e.target.value)} />
        )}
      </Field>
      <Field label="Email" error={errors.email ?? serverErrors.email}>
        {(p) => (
          <Input {...p} type="email" name="email" autoComplete="email" value={values.email} onChange={(e) => set("email")(e.target.value)} />
        )}
      </Field>
      <Field label="Password" hint="12 to 128 characters." error={errors.password ?? serverErrors.password}>
        {(p) => (
          <Input
            {...p}
            type="password"
            name="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(e) => set("password")(e.target.value)}
          />
        )}
      </Field>
      <Field label="Confirm password" error={errors.confirmPassword}>
        {(p) => (
          <Input
            {...p}
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={(e) => set("confirmPassword")(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" loading={isLoading} className="w-full">
        Create account
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
