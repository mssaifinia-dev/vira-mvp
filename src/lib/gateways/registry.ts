import type { PaymentGateway } from './types';
import { zarinpalGateway } from './zarinpalGateway';
import { skeletonGateway } from './skeletonGateway';

/** فهرست درگاه‌هایی که «کدشان» در پروژه هست. روشن/خاموش بودن و اولویت‌شان در جدول payment_gateways است (/admin/payment-gateways). */
export const GATEWAYS: Record<string, PaymentGateway> = {
  [zarinpalGateway.key]: zarinpalGateway,
  [skeletonGateway.key]: skeletonGateway,
};

export const DEFAULT_GATEWAY_KEY = zarinpalGateway.key;

export function getGateway(key: string | null | undefined): PaymentGateway | null {
  if (!key) return null;
  return GATEWAYS[key] || null;
}
