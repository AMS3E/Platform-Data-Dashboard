type ParamValue = string | number | boolean | null | undefined | readonly (string | number)[];

/**
 * Builds query parameters for fetchBaseQuery: drops empty values and joins collections with
 * commas (Spring binds comma-separated values to Set/List parameters).
 */
export function queryParams(params: Record<string, ParamValue>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      if (value.length > 0) result[key] = value.join(",");
      continue;
    }
    result[key] = String(value);
  }
  return result;
}
