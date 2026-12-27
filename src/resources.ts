import type { HttpClient } from "./client.js";
import type {
  BankAccountLookupParams,
  BankInstitutionsParams,
  BankTransferParams,
  Currency,
  FundingCalculateParams,
  FundingInitiateParams,
  InternalRecipientLookupParams,
  InternalTransferParams,
  LucreStackResponse,
  StatesParams,
  TransactionListParams,
  BankAccountCurrencyParams,
  WalletCreateParams,
  WalletRetrieveParams,
} from "./types.js";

export interface WriteOptions {
  /** Sent as `X-Idempotency-Key`. See the README for which routes honour it. */
  idempotencyKey?: string;
}

function currencyPath(currency: Currency | string): string {
  const value = String(currency).toLowerCase();
  if (!/^[a-z]{3}$/.test(value)) {
    throw new TypeError(`LucreStack: invalid currency "${String(currency)}".`);
  }
  return value;
}

function required(value: unknown, name: string): void {
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new TypeError(`LucreStack: ${name} is required.`);
  }
}

export class Wallets {
  constructor(private readonly http: HttpClient) {}

  /** Create a wallet in a currency. `POST wallet/manager/create` */
  create(params: WalletCreateParams): Promise<LucreStackResponse> {
    required(params?.currency, "currency");
    return this.http.request("wallet/manager/create", { ...params });
  }

  /** Wallet details and balance. `POST wallet/manager/details` */
  retrieve(params: WalletRetrieveParams): Promise<LucreStackResponse> {
    required(params?.currency, "currency");
    return this.http.request("wallet/manager/details", { ...params }, { retry: true });
  }
}

export class Transactions {
  constructor(private readonly http: HttpClient) {}

  /** Search and page through transactions. `POST transactions/view` */
  list(params: TransactionListParams = {}): Promise<LucreStackResponse> {
    return this.http.request("transactions/view", { ...params }, { retry: true });
  }

  /** Generate a statement for a wallet and date range. `POST transactions/generate-statement` */
  statement(params: TransactionListParams = {}): Promise<LucreStackResponse> {
    return this.http.request("transactions/generate-statement", { ...params }, { retry: true });
  }
}

export class InternalTransfers {
  constructor(private readonly http: HttpClient) {}

  /** Find a LucreStack recipient before sending. `POST wallet/transfer/internal/{currency}/recipient/lookup` */
  lookupRecipient(currency: Currency, params: InternalRecipientLookupParams): Promise<LucreStackResponse> {
    required(params?.identifier, "identifier");
    return this.http.request(`wallet/transfer/internal/${currencyPath(currency)}/recipient/lookup`, { ...params }, { retry: true });
  }

  /**
   * Send money to another LucreStack wallet. Never retried automatically.
   * `POST wallet/transfer/internal/{currency}/initiate/single-direct`
   */
  create(currency: Currency, params: InternalTransferParams, options: WriteOptions = {}): Promise<LucreStackResponse> {
    required(params?.identifier, "identifier");
    required(params?.wallet_id, "wallet_id");
    required(params?.amount, "amount");
    required(params?.authorization_pin, "authorization_pin");
    return this.http.request(
      `wallet/transfer/internal/${currencyPath(currency)}/initiate/single-direct`,
      { ...params },
      { idempotencyKey: options.idempotencyKey },
    );
  }
}

export class BankTransfers {
  constructor(private readonly http: HttpClient) {}

  /** Banks you can send to. `POST wallet/transfer/external/{currency}/recipient/institutions` */
  institutions(currency: Currency, params: BankInstitutionsParams = {}): Promise<LucreStackResponse> {
    return this.http.request(`wallet/transfer/external/${currencyPath(currency)}/recipient/institutions`, { ...params }, { retry: true });
  }

  /**
   * Look up the account holder name before sending. Not retried automatically,
   * because it calls the bank network.
   * `POST wallet/transfer/external/{currency}/recipient/lookup`
   */
  resolveAccount(currency: Currency, params: BankAccountLookupParams): Promise<LucreStackResponse> {
    required(params?.code, "code");
    required(params?.number, "number");
    return this.http.request(`wallet/transfer/external/${currencyPath(currency)}/recipient/lookup`, { ...params });
  }

  /**
   * Send money to a bank account. Never retried automatically.
   * `POST wallet/transfer/external/{currency}/initiate/single-direct`
   */
  create(currency: Currency, params: BankTransferParams, options: WriteOptions = {}): Promise<LucreStackResponse> {
    required(params?.code, "code");
    required(params?.number, "number");
    required(params?.wallet_id, "wallet_id");
    required(params?.amount, "amount");
    required(params?.authorization_pin, "authorization_pin");
    return this.http.request(
      `wallet/transfer/external/${currencyPath(currency)}/initiate/single-direct`,
      { ...params },
      { idempotencyKey: options.idempotencyKey },
    );
  }
}

export class Transfers {
  readonly internal: InternalTransfers;
  readonly bank: BankTransfers;

  constructor(http: HttpClient) {
    this.internal = new InternalTransfers(http);
    this.bank = new BankTransfers(http);
  }
}

export class Funding {
  constructor(private readonly http: HttpClient) {}

  /** Start a wallet funding and get payment instructions. `POST wallet/fund/initiate` */
  initiate(params: FundingInitiateParams, options: WriteOptions = {}): Promise<LucreStackResponse> {
    required(params?.wallet_id, "wallet_id");
    required(params?.amount, "amount");
    if (!Array.isArray(params.method) || params.method.length === 0) {
      throw new TypeError("LucreStack: method must be a non-empty array.");
    }
    return this.http.request("wallet/fund/initiate", { ...params }, { idempotencyKey: options.idempotencyKey });
  }

  /** Fees for a funding method. `POST wallet/fund/calculator` */
  calculate(params: FundingCalculateParams): Promise<LucreStackResponse> {
    required(params?.wallet_id, "wallet_id");
    required(params?.amount, "amount");
    required(params?.selected_method, "selected_method");
    return this.http.request("wallet/fund/calculator", { ...params }, { retry: true });
  }
}

export class BankAccounts {
  constructor(private readonly http: HttpClient) {}

  /** `POST service/bankaccount/supported-currencies` */
  supportedCurrencies(): Promise<LucreStackResponse> {
    return this.http.request("service/bankaccount/supported-currencies", {}, { retry: true });
  }

  /** `POST service/bankaccount/supported-institutions` */
  supportedInstitutions(params: BankAccountCurrencyParams): Promise<LucreStackResponse> {
    required(params?.currency, "currency");
    return this.http.request(
      "service/bankaccount/supported-institutions",
      { deposit_currency: params.currency, ...params },
      { retry: true },
    );
  }

  /** Issue a bank account for receiving deposits. `POST service/bankaccount/generate` */
  generate(params: BankAccountCurrencyParams, options: WriteOptions = {}): Promise<LucreStackResponse> {
    required(params?.currency, "currency");
    return this.http.request(
      "service/bankaccount/generate",
      { deposit_currency: params.currency, ...params },
      { idempotencyKey: options.idempotencyKey },
    );
  }

  /** Your bank account for a currency. `POST service/bankaccount/details` */
  retrieve(params: Pick<BankAccountCurrencyParams, "currency">): Promise<LucreStackResponse> {
    required(params?.currency, "currency");
    return this.http.request("service/bankaccount/details", { ...params }, { retry: true });
  }
}

export class Checkout {
  constructor(private readonly http: HttpClient) {}

  /** A checkout session by reference. `GET checkout/session?reference_code=` */
  retrieveSession(referenceCode: string): Promise<LucreStackResponse> {
    required(referenceCode, "referenceCode");
    return this.http.request("checkout/session", undefined, {
      method: "GET",
      query: { reference_code: referenceCode },
      retry: true,
    });
  }

  /** Banks available for a checkout session. `POST checkout/institutions` */
  institutions(referenceCode: string): Promise<LucreStackResponse> {
    required(referenceCode, "referenceCode");
    return this.http.request("checkout/institutions", { reference_code: referenceCode }, { retry: true });
  }
}

export class Misc {
  constructor(private readonly http: HttpClient) {}

  /** `POST misc/country` */
  countries(): Promise<LucreStackResponse> {
    return this.http.request("misc/country", {}, { retry: true });
  }

  /** `POST misc/state` */
  states(params: StatesParams): Promise<LucreStackResponse> {
    required(params?.country_code, "country_code");
    return this.http.request("misc/state", { ...params }, { retry: true });
  }

  /**
   * Upload a file (PDF, JPEG, PNG, CSV or MP4, up to 10 MB) and get back a `file_url`
   * you can pass to other endpoints. `POST misc/file-upload`
   */
  uploadFile(file: Blob, filename: string): Promise<LucreStackResponse<{ file_url: string }>> {
    required(filename, "filename");
    const form = new FormData();
    form.append("file", file, filename);
    return this.http.request("misc/file-upload", form);
  }
}
