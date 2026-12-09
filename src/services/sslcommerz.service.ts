import "server-only";
import { ApiError, NotImplementedError, ServiceUnavailableError } from "@/lib/api-error";
import { getSslCommerzConfig, type SslCommerzConfig } from "@/config/env";

const SANDBOX_BASE = "https://sandbox.sslcommerz.com";
const LIVE_BASE = "https://securepay.sslcommerz.com";

export interface SslCommerzInitPayload {
  total_amount: number;
  currency?: string;
  tran_id: string;
  success_url: string;
  fail_url: string;
  cancel_url: string;
  ipn_url?: string;
  cus_name: string;
  cus_email: string;
  cus_phone: string;
  cus_add1?: string;
  product_name: string;
  product_category: string;
  product_profile: string;
  shipping_method: string;
  num_of_item?: number;
}

export interface SslCommerzValidationResponse {
  status: string;
  tran_id?: string;
  amount?: string;
  currency?: string;
  val_id?: string;
  bank_tran_id?: string;
  card_type?: string;
  error?: string;
  [key: string]: unknown;
}

export interface SslCommerzInitResult {
  gatewayPageUrl: string;
  sessionKey?: string;
}

function requireConfig(): SslCommerzConfig {
  const config = getSslCommerzConfig();
  if (!config) {
    throw new ServiceUnavailableError(
      "SSLCommerz is not configured. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD.",
    );
  }
  return config;
}

function gatewayBase(config: SslCommerzConfig): string {
  return config.isSandbox ? SANDBOX_BASE : LIVE_BASE;
}

export const sslCommerzService = {
  isConfigured(): boolean {
    return getSslCommerzConfig() !== null;
  },

  async initiateTransaction(payload: SslCommerzInitPayload): Promise<SslCommerzInitResult> {
    const config = requireConfig();

    const body = new URLSearchParams();
    body.set("store_id", config.storeId);
    body.set("store_passwd", config.storePassword);
    for (const [key, value] of Object.entries(payload)) {
      if (value !== undefined && value !== null) body.set(key, String(value));
    }

    let response: Response;
    try {
      response = await fetch(`${gatewayBase(config)}/gwprocess/v4/api.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        cache: "no-store",
      });
    } catch (error) {
      throw new ServiceUnavailableError("Could not reach the SSLCommerz payment gateway");
    }

    if (!response.ok) {
      throw new ApiError(502, "PAYMENT_GATEWAY_ERROR", `SSLCommerz responded with ${response.status}`);
    }

    const data = (await response.json()) as {
      status?: string;
      failedreason?: string;
      sessionkey?: string;
      GatewayPageURL?: string;
    };

    if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
      throw new ApiError(
        502,
        "PAYMENT_GATEWAY_ERROR",
        data.failedreason ?? "SSLCommerz rejected the payment request",
      );
    }

    return { gatewayPageUrl: data.GatewayPageURL, sessionKey: data.sessionkey };
  },

  /**
   * Server-to-server validation. A browser redirect is never trusted on its
   * own - the transaction must be validated with SSLCommerz first.
   */
  async validateTransaction(valId: string): Promise<SslCommerzValidationResponse> {
    const config = requireConfig();

    const url = new URL(`${gatewayBase(config)}/validator/api/validationserverAPI.php`);
    url.searchParams.set("val_id", valId);
    url.searchParams.set("store_id", config.storeId);
    url.searchParams.set("store_passwd", config.storePassword);
    url.searchParams.set("format", "json");

    let response: Response;
    try {
      response = await fetch(url, { cache: "no-store" });
    } catch (error) {
      throw new ServiceUnavailableError("Could not reach the SSLCommerz validation API");
    }

    if (!response.ok) {
      throw new ApiError(502, "PAYMENT_GATEWAY_ERROR", `SSLCommerz responded with ${response.status}`);
    }

    return (await response.json()) as SslCommerzValidationResponse;
  },

  async refundTransaction(): Promise<never> {
    // TODO: implement when the merchant account has refunds enabled. The
    // SSLCommerz refund API requires the bank transaction id, refund amount
    // and refund remarks, and is not available for every transaction type.
    throw new NotImplementedError(
      "Automatic SSLCommerz refunds are not implemented. Process the refund in the SSLCommerz merchant panel.",
    );
  },
};
