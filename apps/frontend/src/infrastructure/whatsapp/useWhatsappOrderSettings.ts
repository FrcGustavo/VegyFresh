import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCollectionItems } from "@vegyfresh/api-client";
import { usersApi, whatsappApi } from "@/infrastructure/api/resources";
import type { UpdateWhatsappOrderSettingsInput } from "@/infrastructure/api/types";

export function useWhatsappOrderSettings(
  organizationId: string,
  userId: string,
  search: string,
  canListUsers: boolean,
) {
  const client = useQueryClient();
  const scope = ["whatsapp", "order-settings", organizationId, userId];
  const settings = useQuery({
    queryKey: scope,
    queryFn: ({ signal }) => whatsappApi.getOrderSettings({ signal }),
  });
  const users = useQuery({
    queryKey: [...scope, "responsibles", search],
    enabled: canListUsers && settings.data?.available === true,
    queryFn: ({ signal }) =>
      usersApi.getAll({ search, limit: "25" }, { signal }),
    select: getCollectionItems,
  });

  return {
    settings,
    users,
    save: async (input: UpdateWhatsappOrderSettingsInput) => {
      const saved = await whatsappApi.updateOrderSettings(input);
      client.setQueryData(scope, saved);
    },
  };
}
