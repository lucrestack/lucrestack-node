export type Environment = "test" | "live";

/** Currencies the LucreStack wallet routes accept in their path, lowercase. */
export type Currency =
  | "ngn"
  | "usd"
  | "gbp"
  | "eur"
  | "ghs"
  | "kes"
  | "sar"
  | "cny"
  | "xaf"
  | "xof"
  | "hkd"
  | "inr"
  | "zar";

export const CURRENCIES: readonly Currency[] = [
  "ngn",
  "usd",
  "gbp",
  "eur",
  "ghs",
  "kes",
  "sar",
  "cny",
  "xaf",
  "xof",
  "hkd",
  "inr",
  "zar",
];

/** The envelope every successful LucreStack call returns. */
export interface LucreStackResponse<T = unknown> {
  status: "success";
  message: string;
  response_code?: number;
  data: T;
  [key: string]: unknown;
}

export type Id = string | number;

export interface WalletCreateParams {
  currency: Currency;
}

export interface WalletRetrieveParams {
  currency: Currency;
  wallet_id?: Id;
}

export interface TransactionListParams {
  currency?: Currency;
  wallet_id?: Id;
  reference_code?: string;
  batch_code?: string;
  type?: string;
  status?: string;
  amount?: number | string;
  order_by?: string;
  /** YYYY-MM-DD */
  date_filter_from?: string;
  /** YYYY-MM-DD */
  date_filter_to?: string;
  page?: number;
  limit?: number;
}

export interface InternalRecipientLookupParams {
  /** LucreStack username, email, phone or wallet identifier of the recipient. */
  identifier: string;
}

export interface InternalTransferParams {
  identifier: string;
  wallet_id: Id;
  amount: number | string;
  remark?: string;
  authorization_pin: string;
}

export interface BankInstitutionsParams {
  country_code?: string;
}

export interface BankAccountLookupParams {
  /** Bank code from `transfers.bank.institutions()`. */
  code: string;
  /** Account number. */
  number: string;
}

export interface BankTransferParams {
  code: string;
  number: string;
  wallet_id: Id;
  amount: number | string;
  remark?: string;
  authorization_pin: string;
}

export interface FundingInitiateParams {
  wallet_id: Id;
  amount: number | string;
  /**
   * Payment methods to offer, for example `["card", "dynamic_virtual_account", "ussd"]`.
   * `static_virtual_account` and `dynamic_virtual_account` are the API values for static and dynamic bank accounts.
   */
  method: string[];
  bearer?: string;
  recurring_payment?: "Yes" | "No";
  /** Reference code of the static bank account to pay into. */
  static_virtual_account_reference_code?: string;
  [key: string]: unknown;
}

export interface FundingCalculateParams {
  wallet_id: Id;
  amount: number | string;
  selected_method: string;
}

export interface BankAccountCurrencyParams {
  currency: Currency;
  deposit_currency?: Currency;
}

export interface StatesParams {
  country_code: string;
}
