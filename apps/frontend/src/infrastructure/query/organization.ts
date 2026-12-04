import { mutationOptions, queryOptions, type QueryClient } from "@tanstack/react-query";
import { organizationsApi } from "../api/resources";
import { inventoryQueryOptions } from "./inventory";
import { purchasesQueryOptions } from "./purchases";
import {
  clientsQueryOptions,
  ordersQueryOptions,
  priceListsQueryOptions,
  productPricesQueryOptions,
  productsQueryOptions,
  suppliersQueryOptions,
} from "./resources";

export const organizationsQueryOptions = {
  keys: {
    all: ["organizations"] as const,
    detail: (id: string) => ["organizations", "detail", id] as const,
  },
  detail: (id: string) =>
    queryOptions({
      queryKey: organizationsQueryOptions.keys.detail(id),
      queryFn: ({ signal }) => organizationsApi.get(id, { signal }),
    }),
};

export const organizationsMutationOptions = {
  create: (queryClient: QueryClient) =>
    mutationOptions({
      mutationKey: ["organizations", "create"],
      mutationFn: organizationsApi.create,
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: organizationsQueryOptions.keys.all,
        }),
    }),
  update: (queryClient: QueryClient) =>
    mutationOptions({
      mutationKey: ["organizations", "update"],
      mutationFn: ({
        id,
        input,
      }: {
        id: string;
        input: Parameters<typeof organizationsApi.update>[1];
      }) => organizationsApi.update(id, input),
      onSuccess: (_data, { id }) =>
        queryClient.invalidateQueries({
          queryKey: organizationsQueryOptions.keys.detail(id),
        }),
    }),
  deleteCatalog: (queryClient: QueryClient) =>
    mutationOptions({
      mutationKey: ["organizations", "deleteCatalog"],
      mutationFn: ({
        id,
        input,
      }: {
        id: string;
        input: Parameters<typeof organizationsApi.deleteCatalog>[1];
      }) => organizationsApi.deleteCatalog(id, input),
      onSuccess: () =>
        Promise.all(
          [
            clientsQueryOptions,
            suppliersQueryOptions,
            productsQueryOptions,
            priceListsQueryOptions,
            productPricesQueryOptions,
            ordersQueryOptions,
            purchasesQueryOptions,
            inventoryQueryOptions,
          ].map(({ keys }) =>
            queryClient.invalidateQueries({ queryKey: keys.all }),
          ),
        ),
    }),
};
