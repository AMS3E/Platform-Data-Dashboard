import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { SerializedError } from "@reduxjs/toolkit";
import type { ProblemDetail } from "./api-types";

type ApiError = FetchBaseQueryError | SerializedError | undefined | null;

function isFetchError(error: ApiError): error is FetchBaseQueryError {
  return !!error && typeof error === "object" && "status" in error;
}

export function problemOf(error: ApiError): ProblemDetail | null {
  if (!isFetchError(error)) return null;
  const data = (error as { data?: unknown }).data;
  if (data && typeof data === "object" && ("detail" in data || "code" in data || "title" in data)) {
    return data as ProblemDetail;
  }
  return null;
}

export function errorStatus(error: ApiError): number | string | null {
  return isFetchError(error) ? error.status : null;
}

export function errorCode(error: ApiError): string | null {
  return problemOf(error)?.code ?? null;
}

/** A sentence that is safe and useful to show to the user. */
export function errorMessage(error: ApiError, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  const problem = problemOf(error);
  if (problem?.detail) return problem.detail;
  if (isFetchError(error)) {
    if (error.status === "FETCH_ERROR") return "The server cannot be reached. Check your connection and try again.";
    if (error.status === "TIMEOUT_ERROR") return "The request timed out. Please try again.";
    if (error.status === "PARSING_ERROR") return fallback;
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.status === 403) return "You do not have permission to do this.";
    if (error.status === 404) return "The requested item was not found.";
    if (error.status === 429) return "Too many attempts. Please wait a moment and try again.";
  }
  return fallback;
}

/** Field errors from a validation problem, keyed by field name. */
export function fieldErrors(error: ApiError): Record<string, string> {
  const problem = problemOf(error);
  const result: Record<string, string> = {};
  for (const item of problem?.errors ?? []) {
    if (!result[item.field]) result[item.field] = item.message;
  }
  return result;
}
