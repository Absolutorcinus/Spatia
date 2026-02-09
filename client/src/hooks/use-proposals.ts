import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";

// Type for the proposal generation request input
type GenerateProposalInput = z.infer<typeof api.proposals.generate.input>;

export function useProposals(roomId: number) {
  return useQuery({
    queryKey: [api.proposals.list.path, roomId],
    queryFn: async () => {
      const url = buildUrl(api.proposals.list.path, { roomId });
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch proposals");
      return api.proposals.list.responses[200].parse(await res.json());
    },
    enabled: !!roomId,
    // Poll every 3 seconds to check for status updates on pending proposals
    refetchInterval: 3000, 
  });
}

export function useProposal(id: number) {
  return useQuery({
    queryKey: [api.proposals.get.path, id],
    queryFn: async () => {
      const url = buildUrl(api.proposals.get.path, { id });
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch proposal details");
      return api.proposals.get.responses[200].parse(await res.json());
    },
    enabled: !!id,
    // Poll if status is pending or processing
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data && (data.status === 'pending' || data.status === 'processing')) {
        return 2000;
      }
      return false;
    }
  });
}

export function useGenerateProposal(roomId: number) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: GenerateProposalInput) => {
      const url = buildUrl(api.proposals.generate.path, { roomId });
      const res = await fetch(url, {
        method: api.proposals.generate.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        if (res.status === 400) {
          const error = api.proposals.generate.responses[400].parse(await res.json());
          throw new Error(error.message);
        }
        throw new Error("Failed to start proposal generation");
      }
      return api.proposals.generate.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.proposals.list.path, roomId] });
      toast({
        title: "Generating Proposal",
        description: "AI is analyzing your room. This may take a moment.",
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

export function useDeleteProposal(roomId: number) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (proposalId: number) => {
      const url = buildUrl(api.proposals.delete.path, { id: proposalId });
      const res = await fetch(url, {
        method: api.proposals.delete.method,
      });

      if (!res.ok) {
        if (res.status === 404) {
          throw new Error("Proposal not found");
        }
        throw new Error("Failed to delete proposal");
      }
      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.proposals.list.path, roomId] });
      toast({
        title: "Deleted",
        description: "Proposal has been removed.",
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
