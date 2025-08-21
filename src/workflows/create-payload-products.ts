import { createWorkflow, transform, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { createPayloadItemsStep } from "./steps/create-payload-items"
import { updateProductsWorkflow, useQueryGraphStep } from "@medusajs/medusa/core-flows"

type WorkflowInput = {
  product_ids: string[]
}

export const createPayloadProductsWorkflow = createWorkflow(
  "create-payload-products",
  (input: WorkflowInput) => {
    const { data: products } = useQueryGraphStep({
      entity: "product",
      fields: [
        "id",
        "title",
        "handle",
        "subtitle",
        "description",
        "created_at",
        "updated_at",
        "options.*",
        "variants.*",
        "variants.options.*",
        "thumbnail",
        "images.*",
      ],
      filters: {
        id: input.product_ids,
      },
      options: {
        throwIfKeyNotFound: true,
      },
    })

    const createData = transform({
      products,
    }, (data) => {
      // Ensure products is a plain array to avoid type complexity
      const plainProducts: any[] = Array.isArray(data.products)
        ? data.products.map((p) => (typeof p === "object" && p !== null ? { ...p } : p))
        : Array.from(data.products ?? []).map((p) => (typeof p === "object" && p !== null ? { ...p } : p));

      return {
        collection: "products",
        items: plainProducts.map((product) => {
          const typedProduct = product as {
            id: string
            title: string
            handle: string
            subtitle?: string
            description?: string
            created_at: string
            updated_at: string
            options: Array<{ id: string; title: string }>
            variants: Array<{
              id: string
              title: string
              options: Array<{
                id: string
                option?: { id: string }
                value: string
              }>
            }>
          }
          return {
            medusa_id: typedProduct.id,
            createdAt: typedProduct.created_at as string,
            updatedAt: typedProduct.updated_at as string,
            title: typedProduct.title,
            handle: typedProduct.handle,
            subtitle: typedProduct.subtitle,
            description: typedProduct.description || "",
            options: typedProduct.options.map((option) => ({
              title: option.title,
              medusa_id: option.id,
            })),
            variants: typedProduct.variants.map((variant) => ({
              title: variant.title,
              medusa_id: variant.id,
              option_values: variant.options.map((option) => ({
                medusa_id: option.id,
                medusa_option_id: option.option?.id,
                value: option.value,
              })),
            })),
          }
        }),
      }
    })

    const { items } = createPayloadItemsStep(
      createData
    )

    const updateData = transform({
      items,
    }, (data) => {
      return data.items.map((item) => ({
        id: item.medusa_id,
        metadata: {
          payload_id: item.id,
        },
      }))
    })

    updateProductsWorkflow.runAsStep({
      input: {
        products: updateData,
      },
    })

    return new WorkflowResponse({
      items,
    })
  }
)