import { baseApi } from "@/store/base-api";
import { queryParams } from "@/store/query-params";
import type { AuditLog, ItemsResponse, PageResponse, Role, UserStatus, UserSummary } from "@/lib/api-types";

export interface UsersQuery {
  q?: string;
  status?: UserStatus;
  page?: number;
  size?: number;
}

export interface AuditLogsQuery {
  action?: string;
  targetType?: string;
  targetId?: string;
  since?: string;
  page?: number;
  size?: number;
}

export const adminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getUsers: build.query<PageResponse<UserSummary>, UsersQuery | void>({
      query: (q) => ({
        url: "/users",
        params: queryParams({ q: q?.q, status: q?.status, page: q?.page, size: q?.size ?? 20 }),
      }),
      providesTags: ["User"],
    }),
    updateUserStatus: build.mutation<UserSummary, { id: string; status: UserStatus }>({
      query: ({ id, status }) => ({ url: `/users/${id}/status`, method: "PATCH", body: { status } }),
      invalidatesTags: ["User"],
    }),
    updateUserRoles: build.mutation<UserSummary, { id: string; roles: string[] }>({
      query: ({ id, roles }) => ({ url: `/users/${id}/roles`, method: "PUT", body: { roles } }),
      invalidatesTags: ["User"],
    }),
    getRoles: build.query<ItemsResponse<Role>, void>({
      query: () => "/roles",
      providesTags: ["Role"],
    }),
    getAuditLogs: build.query<PageResponse<AuditLog>, AuditLogsQuery | void>({
      query: (q) => ({
        url: "/audit-logs",
        params: queryParams({
          action: q?.action,
          targetType: q?.targetType,
          targetId: q?.targetId,
          since: q?.since,
          page: q?.page,
          size: q?.size ?? 20,
        }),
      }),
      providesTags: ["Audit"],
    }),
  }),
});

export const {
  useGetUsersQuery,
  useUpdateUserStatusMutation,
  useUpdateUserRolesMutation,
  useGetRolesQuery,
  useGetAuditLogsQuery,
} = adminApi;
