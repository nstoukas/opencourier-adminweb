// Spec 0079 (hand edited): a message to a restaurant's own system (its webhook), as the admin routes answer it.
// Ids, statuses and times only: the server stores no message body.

// The backend's EnumPartnerWebhookStatus (handMirrors.test.ts compares the two).
export type PartnerWebhookStatus = 'WAITING' | 'DELIVERED' | 'GIVEN_UP'

export interface PartnerWebhookMessageAdminDto {
    id: string;
    deliveryId: string;
    // 1, 2, 3 per order.
    sequence: number;
    eventType: string;
    oldStatus: string;
    newStatus: string;
    status: PartnerWebhookStatus;
    tries: number;
    // A short reason: "HTTP 500", "no answer in 5 s", "cannot sign", "no address".
    lastAnswer: string | null;
    // Row 387: the same reason as a code and values (absent from an older server).
    lastAnswerCode?: string | null;
    lastAnswerParams?: Record<string, string | number | null> | null;
    occurredAt: Date;
    deliveredAt: Date | null;
    givenUpAt: Date | null;
    resentAt: Date | null;
}

// The restaurant page's block (AC-11): given up in the last 7 days, `givenUp` the newest 100 of them.
export interface PartnerWebhookMessagesAdminDto {
    lastDeliveredAt: Date | null;
    waitingCount: number;
    givenUpCount: number;
    givenUp: PartnerWebhookMessageAdminDto[];
}

// A new signing secret, shown once (AC-8).
export interface PartnerWebhookSecretAdminDto {
    secret: string;
    createdAt: Date;
    // Until when the secret it replaced still signs; null when it replaced none.
    previousValidUntil: Date | null;
}

const dateOrNull = (value: unknown): Date | null => (value === null || value === undefined ? null : new Date(value as string));

export function PartnerWebhookMessageAdminDtoFromJSON(json: any): PartnerWebhookMessageAdminDto {
    return {
        id: json['id'],
        deliveryId: json['deliveryId'],
        sequence: json['sequence'],
        eventType: json['eventType'],
        oldStatus: json['oldStatus'],
        newStatus: json['newStatus'],
        status: json['status'],
        tries: json['tries'],
        lastAnswer: json['lastAnswer'] ?? null,
        lastAnswerCode: json['lastAnswerCode'] ?? null,
        lastAnswerParams: json['lastAnswerParams'] ?? null,
        occurredAt: new Date(json['occurredAt']),
        deliveredAt: dateOrNull(json['deliveredAt']),
        givenUpAt: dateOrNull(json['givenUpAt']),
        resentAt: dateOrNull(json['resentAt']),
    };
}

export function PartnerWebhookMessagesAdminDtoFromJSON(json: any): PartnerWebhookMessagesAdminDto {
    return {
        lastDeliveredAt: dateOrNull(json['lastDeliveredAt']),
        waitingCount: json['waitingCount'],
        givenUpCount: json['givenUpCount'],
        givenUp: ((json['givenUp'] ?? []) as any[]).map(PartnerWebhookMessageAdminDtoFromJSON),
    };
}

export function PartnerWebhookSecretAdminDtoFromJSON(json: any): PartnerWebhookSecretAdminDto {
    // A missing secret would open an empty "copy it now" panel, so a malformed answer is an error.
    if (typeof json?.secret !== 'string' || json.secret === '') {
        throw new Error('The server did not send a new secret. Try again.');
    }
    return {
        secret: json['secret'],
        createdAt: new Date(json['createdAt']),
        previousValidUntil: dateOrNull(json['previousValidUntil']),
    };
}
