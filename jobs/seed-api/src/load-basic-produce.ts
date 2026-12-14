import { parseArgs } from "node:util";
import {
  createApiClient,
  createFetchTransport,
  getCollectionItems,
  type ApiClient,
  type Product,
} from "@vegyfresh/api-client";
import { loadSeedConfig } from "./config/seed-config.js";
import { basicProduce } from "./domain/basic-produce.js";

const normalize = (name: string) => name.trim().toLocaleLowerCase("es-MX");

export async function loadBasicProduce(
  api: ApiClient,
  { priceListId, supplierId, apply }: {
    priceListId: string;
    supplierId: string;
    apply: boolean;
  },
) {
  const [priceList, supplier, prices] = await Promise.all([
    api.priceLists.get(priceListId),
    api.suppliers.get(supplierId),
    api.productPrices.getAll().then(getCollectionItems),
  ]);

  const existingProducts = new Map<string, Product[]>();
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const page = getCollectionItems(await api.products.getAll({
      limit: String(pageSize),
      offset: String(offset),
    }));
    for (const product of page) {
      const name = normalize(product.name);
      const matches = existingProducts.get(name) ?? [];
      matches.push(product);
      existingProducts.set(name, matches);
    }
    if (page.length < pageSize) break;
  }

  const pricesByProductId = new Map(
    prices.filter((price) => price.price_list_id === priceList.id)
      .map((price) => [price.product_id, price]),
  );

  // Resolve all conflicts before creating any products or prices.
  const planned = basicProduce.map((item) => {
    const matches = existingProducts.get(normalize(item.name)) ?? [];
    if (matches.length > 1) {
      throw new Error(`Hay varios productos llamados "${item.name}".`);
    }
    const [product] = matches;
    if (product && product.unit !== item.unit) {
      throw new Error(`La unidad de "${item.name}" es ${product.unit} y el catálogo usa ${item.unit}.`);
    }
    const price = product && pricesByProductId.get(product.id);
    return { item, product, price };
  });

  const summary = {
    lista: priceList.name,
    proveedorParaAltas: supplier.name,
    productosNuevos: planned.filter(({ product }) => !product).length,
    preciosNuevos: planned.filter(({ price }) => !price).length,
    preciosExistentes: planned.filter(({ price }) => price).length,
  };
  console.table(summary);
  if (!apply) return summary;

  const productIds: string[] = [];
  for (const { item, product, price } of planned) {
    try {
      const currentProduct = product ?? await api.products.create({
        name: item.name,
        supplier_id: supplier.id,
        unit: item.unit,
        stock: 0,
      });
      if (!price) {
        await api.productPrices.create({
          product_id: currentProduct.id,
          price_list_id: priceList.id,
          price: item.price,
        });
      }
      productIds.push(currentProduct.id);
    } catch (error) {
      throw new Error(`Falló la carga de "${item.name}" tras completar ${productIds.length} productos.`, {
        cause: error,
      });
    }
  }

  const savedIds = new Set(getCollectionItems(await api.productPrices.getAll())
    .filter((price) => price.price_list_id === priceList.id)
    .map((price) => price.product_id));
  if (productIds.some((id) => !savedIds.has(id))) {
    throw new Error("La lista no contiene todos los productos después de la carga.");
  }
  console.log(`Verificados ${productIds.length} productos con precio en "${priceList.name}".`);
  return summary;
}

async function main() {
  const { values } = parseArgs({
    options: {
      "price-list-id": { type: "string" },
      "supplier-id": { type: "string" },
      apply: { type: "boolean" },
      catalog: { type: "boolean" },
    },
  });

  if (values.catalog || process.env.BASIC_PRODUCE_CATALOG === "1") {
    console.table(basicProduce);
    return;
  }

  const priceListId = values["price-list-id"] ?? process.env.BASIC_PRODUCE_PRICE_LIST_ID;
  const supplierId = values["supplier-id"] ?? process.env.BASIC_PRODUCE_SUPPLIER_ID;
  if (!priceListId || !supplierId) {
    throw new Error("Indica BASIC_PRODUCE_PRICE_LIST_ID y BASIC_PRODUCE_SUPPLIER_ID.");
  }

  const { baseUrl, token } = loadSeedConfig();
  const api = createApiClient({ request: createFetchTransport({ baseUrl, token }) });
  const apply = values.apply ?? process.env.BASIC_PRODUCE_APPLY === "1";
  await loadBasicProduce(api, { priceListId, supplierId, apply });
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    if (error instanceof Error && error.cause instanceof Error) {
      console.error(error.cause.message);
    }
    process.exitCode = 1;
  });
}
