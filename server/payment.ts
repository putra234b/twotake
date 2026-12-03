import crypto from 'crypto';
import type { PaymentGatewayProvider, PaymentStatus } from '../src/types.ts';

export interface GatewayReadiness {
  provider: PaymentGatewayProvider;
  mode: 'sandbox' | 'production';
  enabled: boolean;
  configured: boolean;
  has_server_key: boolean;
  has_client_key: boolean;
  has_webhook_token: boolean;
  midtrans_webhook_url: string;
  xendit_webhook_url: string;
  missing_env_vars: string[];
}

function getTrimmedEnv(name: string): string {
  return String(process.env[name] || '').trim();
}

export function getGatewayReadiness(
  settings: Record<string, string>,
  baseUrl: string
): GatewayReadiness {
  const rawProvider = String(settings.payment_gateway_provider || 'none').trim();
  const provider: PaymentGatewayProvider =
    rawProvider === 'midtrans' || rawProvider === 'xendit' ? rawProvider : 'none';
  const mode = settings.payment_gateway_mode === 'production' ? 'production' : 'sandbox';
  const enabled = settings.payment_gateway_enabled === '1';

  const midtransServerKey = getTrimmedEnv('MIDTRANS_SERVER_KEY');
  const midtransClientKey = getTrimmedEnv('MIDTRANS_CLIENT_KEY');
  const xenditSecretKey = getTrimmedEnv('XENDIT_SECRET_KEY');
  const xenditCallbackToken = getTrimmedEnv('XENDIT_CALLBACK_TOKEN');

  let hasServerKey = false;
  let hasClientKey = false;
  let hasWebhookToken = false;
  const missingEnvVars: string[] = [];

  if (provider === 'midtrans') {
    hasServerKey = midtransServerKey.length > 0;
    hasClientKey = midtransClientKey.length > 0;
    hasWebhookToken = hasServerKey;
    if (!hasServerKey) missingEnvVars.push('MIDTRANS_SERVER_KEY');
    if (!hasClientKey) missingEnvVars.push('MIDTRANS_CLIENT_KEY');
  } else if (provider === 'xendit') {
    hasServerKey = xenditSecretKey.length > 0;
    hasWebhookToken = xenditCallbackToken.length > 0;
    if (!hasServerKey) missingEnvVars.push('XENDIT_SECRET_KEY');
    if (!hasWebhookToken) missingEnvVars.push('XENDIT_CALLBACK_TOKEN');
  }

  const configured =
    provider === 'midtrans'
      ? hasServerKey
      : provider === 'xendit'
      ? hasServerKey && hasWebhookToken
      : false;

  const normalizedBase = baseUrl.replace(/\/+$/, '');

  return {
    provider,
    mode,
    enabled,
    configured,
    has_server_key: hasServerKey,
    has_client_key: hasClientKey,
    has_webhook_token: hasWebhookToken,
    midtrans_webhook_url: `${normalizedBase}/api/payments/webhook/midtrans`,
    xendit_webhook_url: `${normalizedBase}/api/payments/webhook/xendit`,
    missing_env_vars: missingEnvVars,
  };
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  signatureKey: string
): boolean {
  const serverKey = getTrimmedEnv('MIDTRANS_SERVER_KEY');
  if (!serverKey || !signatureKey) return false;

  const raw = `${orderId}${statusCode}${grossAmount}${serverKey}`;
  const expected = crypto.createHash('sha512').update(raw, 'utf8').digest('hex');

  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  const providedBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyXenditCallbackToken(headerToken: string): boolean {
  const expectedToken = getTrimmedEnv('XENDIT_CALLBACK_TOKEN');
  if (!expectedToken || !headerToken) return false;

  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  const providedBuf = Buffer.from(headerToken.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string
): PaymentStatus {
  const s = transactionStatus.toLowerCase();
  const f = (fraudStatus || '').toLowerCase();

  if (s === 'settlement') return 'paid';
  if (s === 'capture') {
    if (f === 'challenge') return 'pending';
    if (f === 'deny') return 'failed';
    return 'paid';
  }
  if (s === 'pending') return 'pending';
  if (s === 'expire') return 'expired';
  if (s === 'cancel' || s === 'deny' || s === 'failure') return 'failed';
  return 'pending';
}

export function mapXenditStatus(status: string): PaymentStatus {
  const s = status.toUpperCase();
  if (s === 'PAID' || s === 'SETTLED') return 'paid';
  if (s === 'EXPIRED') return 'expired';
  if (s === 'FAILED') return 'failed';
  return 'pending';
}

export async function createProviderCheckoutSession(params: {
  provider: 'midtrans' | 'xendit';
  mode: 'sandbox' | 'production';
  merchantReference: string;
  orderNumber: string;
  amount: number;
  customerName: string;
  customerWhatsapp: string;
  redirectBaseUrl: string;
}): Promise<{
  ok: boolean;
  external_transaction_id?: string;
  payment_url?: string;
  snap_token?: string;
  expires_at?: string | null;
  error?: string;
}> {
  if (params.provider === 'midtrans') {
    const serverKey = getTrimmedEnv('MIDTRANS_SERVER_KEY');
    if (!serverKey) {
      return {
        ok: false,
        error: 'MIDTRANS_SERVER_KEY belum dikonfigurasi di environment server.',
      };
    }

    const endpoint =
      params.mode === 'production'
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

    const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: params.merchantReference,
          gross_amount: Math.round(params.amount),
        },
        customer_details: {
          first_name: params.customerName,
          phone: params.customerWhatsapp,
        },
        callbacks: {
          finish: `${params.redirectBaseUrl}/checkout?order=${encodeURIComponent(params.orderNumber)}`,
        },
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      token?: string;
      redirect_url?: string;
      error_messages?: string[];
    };

    if (!response.ok || !data.redirect_url) {
      return {
        ok: false,
        error:
          data.error_messages?.join(', ') ||
          `Midtrans mengembalikan status ${response.status}.`,
      };
    }

    return {
      ok: true,
      external_transaction_id: params.merchantReference,
      snap_token: data.token || '',
      payment_url: data.redirect_url,
      expires_at: null,
    };
  }

  // Xendit Invoices API
  const xenditKey = getTrimmedEnv('XENDIT_SECRET_KEY');
  if (!xenditKey) {
    return {
      ok: false,
      error: 'XENDIT_SECRET_KEY belum dikonfigurasi di environment server.',
    };
  }

  const authHeader = `Basic ${Buffer.from(`${xenditKey}:`).toString('base64')}`;
  const response = await fetch('https://api.xendit.co/v2/invoices', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({
      external_id: params.merchantReference,
      amount: Math.round(params.amount),
      currency: 'IDR',
      description: `Pembayaran Pesanan ${params.orderNumber} - Nirwana River Cafe & Resto`,
      customer: {
        given_names: params.customerName,
        mobile_number: params.customerWhatsapp,
      },
      success_redirect_url: `${params.redirectBaseUrl}/checkout?order=${encodeURIComponent(params.orderNumber)}`,
      failure_redirect_url: `${params.redirectBaseUrl}/checkout?order=${encodeURIComponent(params.orderNumber)}`,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    invoice_url?: string;
    expiry_date?: string;
    message?: string;
  };

  if (!response.ok || !data.invoice_url) {
    return {
      ok: false,
      error: data.message || `Xendit mengembalikan status ${response.status}.`,
    };
  }

  return {
    ok: true,
    external_transaction_id: data.id || params.merchantReference,
    payment_url: data.invoice_url,
    snap_token: '',
    expires_at: data.expiry_date || null,
  };
}
