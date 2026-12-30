import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { garageOwnerApi, garagesApi, quotesApi, reviewsApi } from '@/api/endpoints';
import type { ServiceStageName } from '@/types';

export function useMyGarages(enabled = true) {
  return useQuery({ queryKey: ['garage-mine'], queryFn: () => garagesApi.mine(), enabled, staleTime: 30_000 });
}

export function useGarageDashboard(garageId?: string) {
  return useQuery({ queryKey: ['garage-dashboard', garageId], queryFn: () => garagesApi.dashboard(garageId as string), enabled: !!garageId, staleTime: 15_000 });
}

export function useGarageJobs(filters?: { garageId?: string; status?: string; serviceType?: string; search?: string }) {
  return useQuery({ queryKey: ['garage-jobs', filters?.garageId ?? '', filters?.status ?? '', filters?.search ?? ''], queryFn: () => garageOwnerApi.jobs(filters), staleTime: 10_000 });
}

export function useGarageJob(id?: string) {
  return useQuery({ queryKey: ['garage-jobs', id], queryFn: () => garageOwnerApi.job(id as string), enabled: !!id });
}

export function useGarageServices(garageId?: string) {
  return useQuery({ queryKey: ['garage-services', garageId], queryFn: () => garageOwnerApi.services(garageId as string), enabled: !!garageId });
}

export function useCatalog() {
  return useQuery({ queryKey: ['services-catalog'], queryFn: () => garageOwnerApi.catalog(), staleTime: 60_000 });
}

export function useGarageReviews(garageId?: string) {
  return useQuery({ queryKey: ['reviews', garageId], queryFn: () => reviewsApi.listByGarage(garageId as string, 1, 20), enabled: !!garageId });
}

export function useGarageMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['garage-mine'] });
    void qc.invalidateQueries({ queryKey: ['garage-jobs'] });
    void qc.invalidateQueries({ queryKey: ['garage-dashboard'] });
    void qc.invalidateQueries({ queryKey: ['garage-services'] });
    void qc.invalidateQueries({ queryKey: ['service-requests'] });
  };
  return {
    accept: useMutation({ mutationFn: (id: string) => garageOwnerApi.accept(id), onSuccess: invalidate }),
    sendQuote: useMutation({ mutationFn: ({ id, body }: { id: string; body: Parameters<typeof garageOwnerApi.sendQuote>[1] }) => garageOwnerApi.sendQuote(id, body), onSuccess: invalidate }),
    negotiate: useMutation({ mutationFn: ({ id, items, opts }: { id: string; items: Parameters<typeof garageOwnerApi.negotiateQuote>[1]; opts?: Parameters<typeof garageOwnerApi.negotiateQuote>[2] }) => garageOwnerApi.negotiateQuote(id, items, opts), onSuccess: invalidate }),
    markStage: useMutation({ mutationFn: ({ id, dto }: { id: string; dto: { stage: ServiceStageName; remarks?: string; mediaUrls?: string[] } }) => garageOwnerApi.markStage(id, dto), onSuccess: invalidate }),
    garageCancel: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => garageOwnerApi.garageCancel(id, reason), onSuccess: invalidate }),
    updateQuote: useMutation({ mutationFn: ({ quoteId, dto }: { quoteId: string; dto: Parameters<typeof quotesApi.update>[1] }) => quotesApi.update(quoteId, dto), onSuccess: invalidate }),
    replyReview: useMutation({ mutationFn: ({ id, reply }: { id: string; reply: string }) => garageOwnerApi.replyReview(id, reply), onSuccess: invalidate }),
  };
}
