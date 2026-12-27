import { HttpClient, type LucreStackOptions, type RequestOptions } from "./client.js";
import { BankAccounts, Checkout, Funding, Misc, Transactions, Transfers, Wallets } from "./resources.js";
import type { Environment, LucreStackResponse } from "./types.js";

export class LucreStack {
  readonly wallets: Wallets;
  readonly transactions: Transactions;
  readonly transfers: Transfers;
  readonly funding: Funding;
  readonly bankAccounts: BankAccounts;
  readonly checkout: Checkout;
  readonly misc: Misc;
  readonly #http: HttpClient;

  constructor(options: LucreStackOptions) {
    this.#http = new HttpClient(options);
    this.wallets = new Wallets(this.#http);
    this.transactions = new Transactions(this.#http);
    this.transfers = new Transfers(this.#http);
    this.funding = new Funding(this.#http);
    this.bankAccounts = new BankAccounts(this.#http);
    this.checkout = new Checkout(this.#http);
    this.misc = new Misc(this.#http);
  }

  get environment(): Environment {
    return this.#http.environment;
  }

  get baseUrl(): string {
    return this.#http.baseUrl;
  }

  /**
   * Call any LucreStack route the SDK does not wrap yet, for example
   * `client.request("service/bankaccount/resubscribe", { channel_id: "..." })`.
   * Not retried unless you pass `{ retry: true }`; only do that for safe reads.
   */
  request<T = unknown>(path: string, body?: Record<string, unknown> | FormData, options?: RequestOptions): Promise<LucreStackResponse<T>> {
    return this.#http.request<T>(path, body, options);
  }
}

export default LucreStack;
export { BASE_URLS } from "./client.js";
export type { LucreStackOptions, RequestOptions } from "./client.js";
export { LucreStackError } from "./errors.js";
export type { LucreStackErrorCode } from "./errors.js";
export type { WriteOptions } from "./resources.js";
export * from "./types.js";
export { VERSION } from "./version.js";
