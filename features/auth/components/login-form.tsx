"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Check, Mail } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/form-controls";
import { errorMessage, fieldErrors } from "@/lib/problem";
import { safeNextPath } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { useLoginMutation } from "../api/auth-api";
import { loginSchema } from "../schemas";
import { useAuthForm } from "../use-auth-form";
import { IconInput, PasswordInput, SubmitButton } from "./auth-controls";
import { ForgotPassword } from "./forgot-password";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [login, { isLoading, error }] = useLoginMutation();
  const { values, errors, field, check, reset } = useAuthForm({ email: "", password: "" });
  const [rememberMe, setRememberMe] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  // The page stays mounted (hidden) after sign-in; once signed out it must not still say "Signed in".
  const signedIn = useAppSelector((s) => s.auth.status === "authenticated") && succeeded;
  const serverErrors = fieldErrors(error);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = check(event.currentTarget, loginSchema, { ...values, email: values.email.trim(), rememberMe });
    if (!data) return;
    setSucceeded(false);
    try {
      await login(data).unwrap();
      setSucceeded(true);
      reset();
      router.replace(safeNextPath(searchParams?.get("next")));
    } catch {
      /* shown below */
    }
  }

  const status = signedIn ? (
    <Alert variant="success">
      <AlertDescription>Signed in. Opening your dashboard…</AlertDescription>
    </Alert>
  ) : error ? (
    <Alert variant="destructive">
      <AlertDescription>{errorMessage(error, "Sign-in failed. Please try again.")}</AlertDescription>
    </Alert>
  ) : searchParams?.get("expired") === "1" ? (
    <Alert variant="warning">
      <AlertDescription>Your session has expired. Please sign in again.</AlertDescription>
    </Alert>
  ) : searchParams?.get("registered") === "1" ? (
    <Alert variant="success">
      <AlertDescription>Your account was created. You can sign in now.</AlertDescription>
    </Alert>
  ) : null;

  return (
    <form onSubmit={onSubmit} noValidate>
      {/* Always rendered (empty when there is nothing to say) so screen readers announce what appears in it. */}
      <div aria-live="assertive" className="[&>*]:mb-5">
        {status}
      </div>
      <div className="flex flex-col gap-5">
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
        <Field label="Password" error={errors.password ?? serverErrors.password}>
          {(p) => (
            <PasswordInput {...p} {...field("password")} autoComplete="current-password" placeholder="Your password" />
          )}
        </Field>

        <div className="flex items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none hover:text-foreground">
            <Checkbox checked={rememberMe} onCheckedChange={(checked) => setRememberMe(checked === true)} />
            Remember Me
          </label>
          <ForgotPassword />
        </div>

        <SubmitButton loading={isLoading} disabled={signedIn}>
          {signedIn ? (
            <>
              <Check aria-hidden="true" className="size-4" /> Signed in
            </>
          ) : (
            "Sign In"
          )}
        </SubmitButton>

        <p className="text-center text-sm text-muted-foreground">
          Don’t have an account?{" "}
          <Link href="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
            Create Account
          </Link>
        </p>
      </div>
    </form>
  );
}
