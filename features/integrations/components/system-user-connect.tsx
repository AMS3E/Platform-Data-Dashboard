"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import type { Connection } from "@/lib/api-types";
import { errorMessage } from "@/lib/problem";
import { useConnectWithTokenMutation } from "../api/integrations-api";
import { type ConnectOrigin, rememberConnectOrigin } from "../connect-origin";

/**
 * A Facebook connection made with a Business system user token (its name ends with "(system user)", as the backend
 * names it). Such a connection has no Facebook login: it is renewed by pasting a new token.
 */
export function isSystemUserConnection(connection: Pick<Connection, "platform" | "externalUserName">): boolean {
  return connection.platform === "FACEBOOK" && (connection.externalUserName?.endsWith("(system user)") ?? false);
}

/**
 * Connect (or renew) a Facebook Business system user with its token. Pages are assigned to the system user in the
 * business portfolio one at a time, and assigning another Page never removes one, unlike a person's Facebook login,
 * whose shared Page list each login replaces. The token is checked with Facebook, stored encrypted and never shown.
 */
export function SystemUserConnect({
  label = "Connect a system user",
  size = "sm",
  disabled,
  origin = "/platforms",
}: {
  label?: string;
  size?: "sm" | "xs";
  disabled?: boolean;
  /** The page the Page selection that follows leads back to. */
  origin?: ConnectOrigin;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [connect, state] = useConnectWithTokenMutation();

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setToken("");
      state.reset();
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      const result = await connect({ slug: "facebook", accessToken: token }).unwrap();
      setToken("");
      setOpen(false);
      rememberConnectOrigin(origin);
      router.push(`/platforms/connections/${result.connectionId}/select?result=connected`);
    } catch {
      /* shown in the dialog */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" size={size} disabled={disabled}>
          <KeyRound className={size === "xs" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden="true" /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <form onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Connect a Business system user</DialogTitle>
            <DialogDescription>
              Assign your Pages to a system user in Meta Business Suite, one at a time. Adding a Page there never removes
              another one, and no Facebook login is needed.
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-muted-foreground">
            <li>
              Open <strong>business.facebook.com/settings</strong> → <strong>Users → System users</strong> →{" "}
              <strong>Add</strong> (role Employee).
            </li>
            <li>
              Under <strong>Accounts → Apps</strong>, make sure this dashboard&apos;s Meta app belongs to the business.
            </li>
            <li>
              On the system user, <strong>Assign assets</strong>: the app, and each Page with access to its insights. Add
              more Pages here later, whenever you like.
            </li>
            <li>
              <strong>Generate new token</strong> → choose the app → expiration <strong>Never</strong> → tick{" "}
              <strong>pages_show_list</strong>, <strong>pages_read_engagement</strong> and <strong>read_insights</strong>.
            </li>
            <li>Copy the token and paste it below.</li>
          </ol>
          <Field
            label="System user token"
            hint="Checked with Facebook, stored encrypted and never shown again."
            error={state.isError ? errorMessage(state.error as never, "The token could not be used.") : null}
          >
            {(props) => (
              <Input
                {...props}
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="EAA…"
              />
            )}
          </Field>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={state.isLoading} disabled={token.trim().length === 0}>
              Connect
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
