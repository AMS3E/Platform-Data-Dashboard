import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { authReducer } from "@/features/auth/auth-slice";
import { dateRangeReducer } from "@/features/filters/date-range-slice";
import { reportingDayReducer } from "@/features/filters/reporting-day-slice";
import { baseApi } from "./base-api";

const rootReducer = combineReducers({
  auth: authReducer,
  dateRange: dateRangeReducer,
  reportingDay: reportingDayReducer,
  [baseApi.reducerPath]: baseApi.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export function makeStore(preloadedState?: Partial<RootState>) {
  return configureStore({
    reducer: rootReducer,
    preloadedState,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
