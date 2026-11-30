import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthResponse, CurrentUser } from "@/lib/api-types";

/**
 * Session state. The access token lives ONLY in memory (this slice); it is never written to
 * localStorage/sessionStorage. The refresh token is an HttpOnly cookie that scripts cannot read.
 */
export type AuthStatus = "unknown" | "authenticated" | "anonymous";

export interface AuthState {
  status: AuthStatus;
  accessToken: string | null;
  accessTokenExpiresAt: string | null;
  user: CurrentUser | null;
  /** True when the session ended because refreshing failed (not an explicit sign-out). */
  expired: boolean;
}

const initialState: AuthState = {
  status: "unknown",
  accessToken: null,
  accessTokenExpiresAt: null,
  user: null,
  expired: false,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    credentialsReceived(state, action: PayloadAction<AuthResponse>) {
      state.status = "authenticated";
      state.accessToken = action.payload.accessToken;
      state.accessTokenExpiresAt = action.payload.accessTokenExpiresAt;
      state.user = action.payload.user;
      state.expired = false;
    },
    userUpdated(state, action: PayloadAction<CurrentUser>) {
      state.user = action.payload;
    },
    sessionExpired(state) {
      state.status = "anonymous";
      state.accessToken = null;
      state.accessTokenExpiresAt = null;
      state.user = null;
      state.expired = true;
    },
    signedOut(state) {
      state.status = "anonymous";
      state.accessToken = null;
      state.accessTokenExpiresAt = null;
      state.user = null;
      state.expired = false;
    },
  },
});

export const { credentialsReceived, userUpdated, sessionExpired, signedOut } = authSlice.actions;
export const authReducer = authSlice.reducer;
