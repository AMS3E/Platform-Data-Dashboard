"use client";

import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { errorMessage, fieldErrors } from "@/lib/problem";
import { publicChannelSchema, validate } from "@/features/auth/schemas";
import { useAddPublicAccountMutation } from "../api/accounts-api";

/** Track a public YouTube channel with the API key. `bare`: without the card frame (inside a dialog). */
export function AddPublicChannelForm({ bare = false, onAdded }: { bare?: boolean; onAdded?: (accountId: string) => void } = {}) {
  const [addPublicAccount, { isLoading, error, reset }] = useAddPublicAccountMutation();
  const [value, setValue] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdded(null);
    const result = validate(publicChannelSchema, { handleOrId: value });
    if (!result.success) {
      setValidationError(result.errors.handleOrId ?? "Enter a channel.");
      return;
    }
    setValidationError(null);
    try {
      const account = await addPublicAccount({ platform: "YOUTUBE", handleOrId: result.data.handleOrId }).unwrap();
      setAdded(account.displayName);
      setValue("");
      onAdded?.(account.id);
    } catch {
      /* shown below */
    }
  }

  const description =
    "Uses public statistics only (no owner sign-in). YouTube’s policy allows storing them for at most 30 days, so long-term history and watch time need the owner to connect the channel.";
  const form = (
    <>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Channel handle, ID or URL" error={validationError ?? fieldErrors(error).handleOrId} className="flex-1">
            {(p) => (
              <Input
                {...p}
                name="handleOrId"
                placeholder="@channel or UC…"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (error) reset();
                }}
              />
            )}
          </Field>
          <Button type="submit" loading={isLoading}>
            Add channel
          </Button>
        </form>
        <div aria-live="polite" className="mt-3">
          {added ? <Alert variant="success"><AlertDescription>{added} was added. The first sync has been queued.</AlertDescription></Alert> : null}
          {error && !fieldErrors(error).handleOrId ? (
            <Alert variant="destructive"><AlertDescription>{errorMessage(error, "The channel could not be added.")}</AlertDescription></Alert>
          ) : null}
        </div>
    </>
  );

  if (bare) {
    return (
      <section id="add-public-channel" aria-labelledby="add-public-channel-heading" className="flex flex-col gap-2">
        <h3 id="add-public-channel-heading" className="text-sm font-semibold">
          Track a public YouTube channel
        </h3>
        <p className="text-[13px] text-muted-foreground">{description}</p>
        {form}
      </section>
    );
  }
  return (
    <Card id="add-public-channel">
      <CardHeader>
        <CardTitle>Track a public YouTube channel</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{form}</CardContent>
    </Card>
  );
}
