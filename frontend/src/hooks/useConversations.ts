import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useChatStore } from '@/store/chatStore';
import { Conversation } from '@/types';
import toast from 'react-hot-toast';

export function useConversations() {
  const queryClient = useQueryClient();
  const { setConversations, addConversation, updateConversation, removeConversation } = useChatStore();

  const query = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const res = await api.get<Conversation[]>('/conversations');
      setConversations(res.data);
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: (title: string) =>
      api.post<Conversation>('/conversations', { title, model: 'qwen2.5' }),
    onSuccess: (res) => {
      addConversation(res.data);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: () => toast.error('Failed to create conversation'),
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      api.put<Conversation>(`/conversations/${id}`, { title }),
    onSuccess: (res, vars) => {
      updateConversation(vars.id, { title: vars.title });
    },
    onError: () => toast.error('Failed to rename'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/conversations/${id}`),
    onSuccess: (_, id) => {
      removeConversation(id);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: () => toast.error('Failed to delete'),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.put(`/conversations/${id}`, { is_archived: true }),
    onSuccess: (_, id) => {
      updateConversation(id, { is_archived: true });
    },
    onError: () => toast.error('Failed to archive'),
  });

  return {
    conversations: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    create: createMutation.mutateAsync,
    rename: renameMutation.mutate,
    delete: deleteMutation.mutate,
    archive: archiveMutation.mutate,
  };
}
