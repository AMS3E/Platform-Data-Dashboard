"use client";

import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import { errorMessage, fieldErrors } from "@/lib/problem";
import { useAppSelector } from "@/store/hooks";
import { useChangePasswordMutation } from "@/features/auth/api/auth-api";
import { changePasswordSchema, validate } from "@/features/auth/schemas";

function ChangePasswordForm() {
  const [changePassword, { isLoading, error, isSuccess, reset }] = useChangePasswordMutation();
  const [values, setValues] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const serverErrors = fieldErrors(error);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    reset();
    const result = validate(changePasswordSchema, values);
    if (!result.success) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    try {
      await changePassword({ currentPassword: result.data.currentPassword, newPassword: result.data.newPassword }).unwrap();
      setValues({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch {
      /* shown below */
    }
  }

  const field = (name: keyof typeof values, label: string, autoComplete: string, hint?: string) => (
    <Field label={label} hint={hint} error={errors[name] ?? serverErrors[name]}>
      {(p) => (
        <Input
          {...p}
          type="password"
          autoComplete={autoComplete}
          value={values[name]}
          onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
        />
      )}
    </Field>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
      <div aria-live="polite">
        {isSuccess ? <Alert variant="success"><AlertDescription>Your password was changed. Other signed-in sessions were signed out.</AlertDescription></Alert> : null}
        {error ? <Alert variant="destructive"><AlertDescription>{errorMessage(error, "The password could not be changed.")}</AlertDescription></Alert> : null}
      </div>
      {field("currentPassword", "Current password", "current-password")}
      {field("newPassword", "New password", "new-password", "12 to 128 characters.")}
      {field("confirmPassword", "Confirm new password", "new-password")}
      <Button type="submit" loading={isLoading} className="self-start">
        Change password
      </Button>
    </form>
  );
}

export function ProfilePanel() {
  const user = useAppSelector((s) => s.auth.user);
  if (!user) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your dashboard account.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Name</dt>
            <dd>{user.displayName}</dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd>{user.email}</dd>
            <dt className="text-muted-foreground">Member since</dt>
            <dd>{formatDateTime(user.createdAt)}</dd>
            <dt className="text-muted-foreground">Roles</dt>
            <dd className="flex flex-wrap gap-1">
              {user.roles.map((r) => (
                <Badge key={r} variant="info">
                  {r}
                </Badge>
              ))}
            </dd>
            <dt className="text-muted-foreground">Permissions</dt>
            <dd className="flex flex-wrap gap-1">
              {user.permissions.map((p) => (
                <Badge key={p}>{p}</Badge>
              ))}
            </dd>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
