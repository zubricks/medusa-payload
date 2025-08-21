// services.ts
import type {
  PayloadModuleOptions,
  PayloadCollectionItem,
  PayloadUpsertData,
  PayloadQueryOptions,
  PayloadItemResult,
  PayloadApiResponse,
  PayloadBulkResult,
} from "./types"
import qs from "qs"
import { MedusaError } from "@medusajs/framework/utils"
// If you're on Node < 18, uncomment:
// import fetch from "node-fetch"

type InjectedDependencies = {
  // add logger/eventBus/etc if needed
}

export default class PayloadModuleService {
  private baseUrl: string
  private headers: Record<string, string>
  private defaultOptions: Record<string, any> = {
    is_from_medusa: true,
  }

  constructor(
    _container: InjectedDependencies,
    options: PayloadModuleOptions
  ) {
    this.validateOptions(options)

    const trimmed = options.serverUrl.replace(/\/+$/, "")
    this.baseUrl = `${trimmed}/api`

    this.headers = {
      "Content-Type": "application/json",
      // "<collection> API-Key <token>"
      Authorization: `${options.userCollection || "users"} API-Key ${options.apiKey}`,
    }
  }

  private validateOptions(options: Record<string, any>): void | never {
    if (!options?.serverUrl) {
      throw new MedusaError(
        MedusaError.Types.INVALID_ARGUMENT,
        "Payload server URL is required"
      )
    }
    if (!options?.apiKey) {
      throw new MedusaError(
        MedusaError.Types.INVALID_ARGUMENT,
        "Payload API key is required"
      )
    }
  }

  /** Core request helper */
  private async makeRequest<T = any>(
    endpoint: string,
    init: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`

    try {
      const res = await fetch(url, {
        ...init,
        headers: { ...this.headers, ...(init.headers || {}) },
      })

      if (!res.ok) {
        let errorData: any = {}
        try { errorData = await res.json() } catch { /* ignore */ }
        throw new MedusaError(
          MedusaError.Types.UNEXPECTED_STATE,
          `Payload API error: ${res.status} ${res.statusText}. ${errorData?.message || ""}`
        )
      }

      if (res.status === 204) {
        // @ts-expect-error allow void for 204
        return undefined
      }
      return (await res.json()) as T
    } catch (err) {
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Failed to communicate with Payload: ${String(err)}`
      )
    }
  }

  // -------------------- CRUD helpers (qs-based) --------------------

  /** Create a document */
  async create<T extends PayloadCollectionItem = PayloadCollectionItem>(
    collection: string,
    data: PayloadUpsertData,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadItemResult<T>> {
    const stringifiedQuery = qs.stringify(
      { ...options, ...this.defaultOptions },
      { addQueryPrefix: true, arrayFormat: "repeat" }
    )
    const endpoint = `/${collection}${stringifiedQuery}` // <-- no extra slash before query
    return await this.makeRequest<PayloadItemResult<T>>(endpoint, {
      method: "POST",
      body: JSON.stringify(data),
    })
  }

  /** Update documents (use options.where or id) */
  async update<T extends PayloadCollectionItem = PayloadCollectionItem>(
    collection: string,
    data: PayloadUpsertData,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadItemResult<T>> {
    const stringifiedQuery = qs.stringify(
      { ...options, ...this.defaultOptions },
      { addQueryPrefix: true, arrayFormat: "repeat" }
    )
    const endpoint = `/${collection}${stringifiedQuery}`
    return await this.makeRequest<PayloadItemResult<T>>(endpoint, {
      method: "PATCH",
      body: JSON.stringify(data),
    })
  }

  /** Delete documents (use options.where or id) */
  async delete(
    collection: string,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadApiResponse> {
    const stringifiedQuery = qs.stringify(
      { ...options, ...this.defaultOptions },
      { addQueryPrefix: true, arrayFormat: "repeat" }
    )
    const endpoint = `/${collection}${stringifiedQuery}`
    return await this.makeRequest<PayloadApiResponse>(endpoint, {
      method: "DELETE",
    })
  }

  /** Find documents */
  async find<T extends PayloadCollectionItem = PayloadCollectionItem>(
    collection: string,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadBulkResult<T>> {
    const stringifiedQuery = qs.stringify(
      { ...options, ...this.defaultOptions },
      { addQueryPrefix: true, arrayFormat: "repeat" }
    )
    const endpoint = `/${collection}${stringifiedQuery}`
    return await this.makeRequest<PayloadBulkResult<T>>(endpoint, {
      method: "GET",
    })
   }

   // List command to sync products
   async list(
    filter: {
      product_id: string | string[]
    }
  ) {
    const collection = filter.product_id ? "products" : "unknown"
    const ids = Array.isArray(filter.product_id) ? filter.product_id : [filter.product_id]
    const result = await this.find(
      collection,
      {
        where: {
          medusa_id: {
            in: ids.join(","),
          },
        },
        depth: 2,
      }
    )

    return result.docs.map((doc) => ({
      ...doc,
      product_id: doc.medusa_id,
    }))
  }
}
