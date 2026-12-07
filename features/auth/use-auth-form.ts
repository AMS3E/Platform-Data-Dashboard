"use client";

import { useState, type ChangeEvent } from "react";
import type { z } from "zod";
import { validate } from "./schemas";

/**
 * Values and per-field errors of the sign-in and sign-up forms. Editing a field clears its error; a failed check
 * focuses the first invalid field, whose message is linked to it by Field (aria-describedby).
 */
export function useAuthForm<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function field(name: keyof T & string) {
    return {
      name,
      value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
        setErrors((current) => {
          if (!(name in current)) return current;
          const next = { ...current };
          delete next[name];
          return next;
        });
      },
    };
  }

  function check<S>(form: HTMLFormElement, schema: z.ZodType<S>, input: unknown): S | null {
    const result = validate(schema, input);
    if (result.success) {
      setErrors({});
      return result.data;
    }
    setErrors(result.errors);
    const selector = Object.keys(result.errors).map((name) => `[name="${name}"]`).join(",");
    form.querySelector<HTMLElement>(selector)?.focus();
    return null;
  }

  /** Cache Components keeps visited pages mounted (hidden): clear submitted values so no password stays behind. */
  function reset() {
    setValues(initial);
    setErrors({});
  }

  return { values, errors, field, check, reset };
}
