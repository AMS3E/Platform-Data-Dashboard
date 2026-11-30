"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { errorMessage, fieldErrors } from "@/lib/problem";
import { safeNextPath } from "@/lib/utils";
import { useLoginMutation } from "../api/auth-api";
import { loginSchema, validate } from "../schemas";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [login, { isLoading, error }] = useLoginMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const expired = searchParams?.get("expired") === "1";
  const registered = searchParams?.get("registered") === "1";
  const serverFieldErrors = fieldErrors(error);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validate(loginSchema, { email: email.trim(), password });
    if (!result.success) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    try {
      await login(result.data).unwrap();
      // Cache Components keeps visited pages mounted (hidden): don't leave the password in the hidden form.
      setEmail("");
      setPassword("");
      router.replace(safeNextPath(searchParams?.get("next")));
    } catch {
      /* shown below */
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-describedby="login-status">
      {expired ? <Alert variant="warning"><AlertDescription>Your session has expired. Please sign in again.</AlertDescription></Alert> : null}
      {registered ? <Alert variant="success"><AlertDescription>Your account was created. You can sign in now.</AlertDescription></Alert> : null}
      <div id="login-status" aria-live="assertive">
        {error ? <Alert variant="destructive"><AlertDescription>{errorMessage(error, "Sign-in failed. Please try again.")}</AlertDescription></Alert> : null}
      </div>
      <Field label="Email" error={errors.email ?? serverFieldErrors.email}>
        {(p) => (
          <Input
            {...p}
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
      </Field>
      <Field label="Password" error={errors.password ?? serverFieldErrors.password}>
        {(p) => (
          <Input
            {...p}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" loading={isLoading} className="w-full">
        Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        No account yet?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Create one
        </Link>
      </p>
    </form>
  );
}
