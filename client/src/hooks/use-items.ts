import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type { InsertItem } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export function useItems(roomId: number) {
  return useQuery({
    queryKey: [api.items.list.path, roomId],
    queryFn: async () => {
      const url = buildUrl(api.items.list.path, { roomId });
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch items");
      return api.items.list.responses[200].parse(await res.json());
    },
    enabled: !!roomId,
  });
}

export function useCreateItem(roomId: number) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: InsertItem) => {
      const url = buildUrl(api.items.create.path, { roomId });
      const res = await fetch(url, {
        method: api.items.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        if (res.status === 400) {
          const error = api.items.create.responses[400].parse(await res.json());
          throw new Error(error.message);
        }
        throw new Error("Failed to add item");
      }
      return api.items.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.items.list.path, roomId] });
      // Also invalidate room details as it includes items
      queryClient.invalidateQueries({ queryKey: [api.rooms.get.path, roomId] });
      toast({
        title: "Item Added",
        description: "New item has been added to the room.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message,
      });
    },
  });
}
