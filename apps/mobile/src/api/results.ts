export type MobileApiMethod = 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';

export type MobileApiUnavailableReason =
  | 'aborted'
  | 'auth'
  | 'invalid_response'
  | 'network'
  | 'server'
  | 'timeout';

export type MobileApiOutcome =
  | 'auth_required'
  | 'conflict'
  | 'not_found'
  | 'ok'
  | 'unauthorized'
  | 'unavailable'
  | 'validation';

export type MobileApiResultMeta = {
  durationMs: number;
  httpStatus: number | null;
  outcome: MobileApiOutcome;
};

export type MobileApiReadResult<T> =
  | { status: 'ok'; data: T; meta: MobileApiResultMeta }
  | { status: 'auth_required'; meta: MobileApiResultMeta }
  | { status: 'unauthorized'; meta: MobileApiResultMeta }
  | {
      status: 'unavailable';
      reason: MobileApiUnavailableReason;
      meta: MobileApiResultMeta;
    };

export type MobileApiDeniedResult = Extract<MobileApiReadResult<never>, { status: 'auth_required' | 'unauthorized' | 'unavailable' }>;

/**
 * A confirmed authorization denial: no session, or the server answered 401 or 403. The client reports a 401 whose
 * revalidation could not finish as `unavailable`/`auth` with `httpStatus` 401, so the status alone is not enough. An
 * auth failure with no HTTP answer (no token could be obtained) is a temporary outage, not a denial.
 */
export function isDeniedResult<R extends { status: string; meta: MobileApiResultMeta }>(result: R): result is R & MobileApiDeniedResult {
  return result.status === 'auth_required' || result.status === 'unauthorized'
    || (result.status === 'unavailable' && (result.meta.httpStatus === 401 || result.meta.httpStatus === 403));
}

export type MobileApiMutationResult<T> =
  | { status: 'ok'; data: T; meta: MobileApiResultMeta }
  | {
      status: 'conflict';
      code:
        | 'STAGES_CHANGED'
        | 'STAGES_DAY_CHANGED'
        | 'IDEMPOTENCY_KEY_REUSED'
        | 'WEIGHT_CHANGED'
        | 'BODY_FUTURE_DATE'
        | 'MEASUREMENT_CHANGED'
        | 'MEASUREMENT_DATE_TAKEN'
        | 'CONFIG_CHANGED'
        | 'PHYSICAL_CHANGED'
        | 'CONFIG_DAY_CHANGED'
        | 'ENERGY_PROFILE_REQUIRED'
        | 'PHYSICAL_WEIGHT_REQUIRED'
        | 'QUICK_SOURCE_CHANGED'
        | 'QUICK_SOURCE_UNAVAILABLE'
        | 'QUICK_SOURCE_UNUSABLE'
        | 'QUICK_PINS_CHANGED'
        | 'MEAL_MOMENT_BANDS_CHANGED'
        | 'QUICK_PIN_UNAVAILABLE'
        | 'SAVED_NAME_EXISTS'
        | 'SAVED_CHANGED'
        | 'SAVED_UNAVAILABLE'
        | 'SAVED_FOOD_CHANGED'
        | 'SAVED_FOOD_UNAVAILABLE'
        | 'FOOD_CHANGED'
        | 'FOOD_UNAVAILABLE'
        | 'FOOD_NAME_EXISTS'
        | 'METRICS_CHANGED'
        | 'METRIC_UNAVAILABLE'
        | 'METRIC_FUTURE_DATE'
        | 'METRIC_CHANGED'
        | 'METRIC_HAS_HISTORY'
        | 'SYSTEM_METRIC_IMMUTABLE'
        | 'SYSTEM_METRIC_PROTECTED'
        | 'METRIC_ORDER_CHANGED'
        | 'CONTEXT_CHANGED'
        | 'CONTEXT_UNAVAILABLE'
        | 'POSSIBLE_DUPLICATE'
        | 'MEAL_CHANGED'
        | 'MEAL_UNAVAILABLE'
        | 'DAY_HAS_HISTORICAL_SUMMARY'
        | 'MEALS_CHANGED'
        | 'MEAL_WITHOUT_CALORIES'
        | 'HISTORICAL_SUMMARY_NOT_COPYABLE'
        | 'COPY_CHANGED'
        | 'PLAN_CHANGED'
        | 'PLAN_ALREADY_EATEN'
        | 'PLAN_SOURCE_UNAVAILABLE'
        | 'ACTIVE_SESSION_EXISTS'
        | 'ROUTINE_LIST_CHANGED'
        | 'PROGRESS_VIEW_CHANGED'
        | 'PROGRESS_VIEW_LIST_CHANGED'
        | 'ROUTINE_CHANGED'
        | 'EXERCISE_CHANGED'
        | 'ROUTINE_TEMPLATE_CHANGED'
        | 'SESSION_EXERCISE_CHANGED'
        | 'SESSION_CHANGED'
        | 'FEELINGS_CHANGED'
        | 'CONFIGURATION_CHANGED'
        | 'REPEATED_CONFIGURATION_MISMATCH'
        | 'FEELINGS_RECEIPT_VERSION_UNAVAILABLE'
        | 'SESSION_CLOSED'
        | 'SESSION_EXERCISE_REMOVED'
        | 'SESSION_EXERCISE_ALREADY_EXISTS'
        | 'NO_COMPLETED_SETS'
        | 'SESSION_NOT_COMPLETED'
        | 'SESSION_DISCARDED'
        | 'SUPPLEMENT_CHANGED'
        | 'SUPPLEMENT_DAY_CHANGED'
        | 'SUPPLEMENT_EVENT_CHANGED'
        | 'SUPPLEMENT_CONTEXT_CHANGED'
        | 'SUPPLEMENT_NUTRITION_CHANGED'
        | 'SUPPLEMENT_SCHEDULE_DAY_OBSERVED'
        | 'SUPPLEMENT_DELETED'
        | 'CATALOG_LINK_CHANGED'
        | 'EXERCISE_ARCHIVED'
        | 'EXERCISE_NAME_TAKEN';
      message: string;
      data?: T;
      meta: MobileApiResultMeta;
    }
  | { status: 'validation'; message: string; meta: MobileApiResultMeta }
  | { status: 'not_found'; message: string; meta: MobileApiResultMeta }
  | { status: 'auth_required'; meta: MobileApiResultMeta }
  | { status: 'unauthorized'; meta: MobileApiResultMeta }
  | {
      status: 'unavailable';
      reason: MobileApiUnavailableReason;
      meta: MobileApiResultMeta;
    };

export type MobileApiRequestResult<T> = MobileApiMutationResult<T>;
