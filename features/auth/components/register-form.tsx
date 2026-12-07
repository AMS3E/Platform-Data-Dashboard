"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Mail, UserRound } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field } from "@/components/ui/form-controls";
import { errorMessage, fieldErrors } from "@/lib/problem";
import { useRegisterMutation } from "../api/auth-api";
import { registerSchema } from "../schemas";
import { useAuthForm } from "../use-auth-form";
import { IconInput, PasswordInput, SubmitButton } from "./auth-controls";

export function RegisterForm() {
  const router = useRouter();
  const [register, { isLoading, error }] = useRegisterMutation();
  const { values, errors, field, check, reset } = useAuthForm({
    displayName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const serverErrors = fieldErrors(error);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = check(event.currentTarget, registerSchema, { ...values, email: values.email.trim() });
    if (!data) return;
    try {
      await register({ email: data.email, displayName: data.displayName, password: data.password }).unwrap();
      reset();
      // The sign-in page confirms the new account.
      router.replace("/login?registered=1");
    } catch {
      /* shown below */
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div aria-live="assertive" className="[&>*]:mb-5">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(error, "Registration failed. Please try again.")}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      <div className="flex flex-col gap-5">
        <Field label="Name" error={errors.displayName ?? serverErrors.displayName}>
          {(p) => <IconInput {...p} {...field("displayName")} icon={UserRound} autoComplete="name" placeholder="Your name" />}
        </Field>
        <Field label="Email" error={errors.email ?? serverErrors.email}>
          {(p) => (
            <IconInput
              {...p}
              {...field("email")}
              icon={Mail}
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
            />
          )}
        </Field>
        <Field label="Password" hint="12 to 128 characters." error={errors.password ?? serverErrors.password}>
          {(p) => <PasswordInput {...p} {...field("password")} autoComplete="new-password" />}
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword}>
          {(p) => <PasswordInput {...p} {...field("confirmPassword")} autoComplete="new-password" />}
        </Field>

        <SubmitButton loading={isLoading}>Create Account</SubmitButton>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </form>
  );
}
