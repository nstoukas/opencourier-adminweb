import { ApiException, ApiExceptionCodeEnum } from "./models";

export const ErrorCode = ApiExceptionCodeEnum
export type ErrorCode = typeof ErrorCode[keyof typeof ErrorCode];

export class ApiError extends Error implements ApiException {
  readonly code: ErrorCode;
  readonly message: string;
  readonly statusCode: number;
  // Only on a bill's 409 (spec 0036, AC-6): the ids of the charges another bill already covers.
  readonly alreadyBilled?: string[];
  // Only on CHARGES_WAIVED (spec 0110, AC-13): the ids of the charges that are waived.
  readonly waived?: string[];
  // Only on BOX_OVER_CAPACITY (spec 0043, AC-6): what the rider holds and what the order takes, out of 100.
  readonly heldUnits?: number;
  readonly deliveryUnits?: number;
  // The values a refusal's sentence fills in (spec 0054, AC-6): `server.error.<code>` in the language files.
  readonly params?: Record<string, unknown>;
  // Only on FINISH_ALREADY_MOVED (spec 0055, AC-7): whether the finish had already set the rider Offline.
  readonly riderSetOffline?: boolean;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode: number,
    alreadyBilled?: string[],
    boxUnits?: { heldUnits: number; deliveryUnits: number },
    params?: Record<string, unknown>,
    riderSetOffline?: boolean,
    waived?: string[],
  ) {
    super(message)
    this.code = code
    this.message = message
    this.statusCode = statusCode
    if (alreadyBilled) this.alreadyBilled = alreadyBilled
    if (waived) this.waived = waived
    if (params) this.params = params
    if (typeof riderSetOffline === 'boolean') this.riderSetOffline = riderSetOffline
    if (boxUnits) {
      this.heldUnits = boxUnits.heldUnits
      this.deliveryUnits = boxUnits.deliveryUnits
    }
  }
}
