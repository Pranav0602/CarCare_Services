import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/api/endpoints';

export function useAdminDashboard() {
  return useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => adminApi.dashboard(), staleTime: 15_000 });
}
export function useAdminGarages(filters?: Parameters<typeof adminApi.garages>[0]) {
  return useQuery({
    queryKey: ['admin', 'garages', filters?.verificationStatus ?? '', filters?.isAcceptingOrders ?? '', filters?.city ?? '', filters?.search ?? '', filters?.limit ?? '', filters?.offset ?? ''],
    queryFn: () => adminApi.garages(filters),
    staleTime: 15_000,
  });
}
export function useAdminGarage(id?: string) {
  return useQuery({ queryKey: ['admin', 'garages', id], queryFn: () => adminApi.garage(id as string), enabled: !!id });
}
export function useAdminUsers(filters?: Parameters<typeof adminApi.users>[0]) {
  return useQuery({
    queryKey: ['admin', 'users', filters?.role ?? '', filters?.accountStatus ?? '', filters?.search ?? '', filters?.limit ?? '', filters?.offset ?? ''],
    queryFn: () => adminApi.users(filters),
    staleTime: 15_000,
  });
}
export function useAdminUser(id?: string) {
  return useQuery({ queryKey: ['admin', 'users', id], queryFn: () => adminApi.user(id as string), enabled: !!id });
}
export function useAdminRequests(filters?: Parameters<typeof adminApi.requests>[0]) {
  return useQuery({
    queryKey: ['admin', 'requests', filters?.status ?? '', filters?.garageId ?? '', filters?.customerId ?? '', filters?.staleOnly ? 'stale' : '', filters?.search ?? '', filters?.dateFrom ?? '', filters?.dateTo ?? '', filters?.limit ?? '', filters?.offset ?? ''],
    queryFn: () => adminApi.requests(filters),
    staleTime: 15_000,
  });
}
export function useAdminRequest(id?: string) {
  return useQuery({ queryKey: ['admin', 'requests', id], queryFn: () => adminApi.request(id as string), enabled: !!id });
}
export function useAdminReviews(filters?: Parameters<typeof adminApi.reviews>[0]) {
  return useQuery({
    queryKey: ['admin', 'reviews', filters?.garageId ?? '', filters?.rating ?? '', filters?.isHidden ? 'hidden' : 'visible', filters?.search ?? '', filters?.limit ?? '', filters?.offset ?? ''],
    queryFn: () => adminApi.reviews(filters),
    staleTime: 15_000,
  });
}
export function useAdminAuditLogs(filters?: Parameters<typeof adminApi.auditLogs>[0]) {
  return useQuery({
    queryKey: ['admin', 'audit-logs', filters?.actorId ?? '', filters?.action ?? '', filters?.entityType ?? '', filters?.entityId ?? '', filters?.dateFrom ?? '', filters?.dateTo ?? '', filters?.limit ?? '', filters?.offset ?? ''],
    queryFn: () => adminApi.auditLogs(filters),
    staleTime: 15_000,
  });
}
export function useAdminSettings() {
  return useQuery({ queryKey: ['admin', 'settings'], queryFn: () => adminApi.settings() });
}

export function useAdminMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin'] });
    void qc.invalidateQueries({ queryKey: ['garage-mine'] });
    void qc.invalidateQueries({ queryKey: ['service-requests'] });
  };
  return {
    verifyGarage: useMutation({ mutationFn: ({ id, dto }: { id: string; dto: { action: 'APPROVE' | 'REJECT' | 'SUSPEND'; reason?: string } }) => adminApi.verifyGarage(id, dto), onSuccess: invalidate }),
    patchGarage: useMutation({ mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminApi.patchGarage>[1] }) => adminApi.patchGarage(id, dto), onSuccess: invalidate }),
    updateUserStatus: useMutation({ mutationFn: ({ id, dto }: { id: string; dto: { status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'; reason?: string } }) => adminApi.updateUserStatus(id, dto), onSuccess: invalidate }),
    updateUserRole: useMutation({ mutationFn: ({ id, role }: { id: string; role: string }) => adminApi.updateUserRole(id, role), onSuccess: invalidate }),
    revokeSessions: useMutation({ mutationFn: (id: string) => adminApi.revokeSessions(id), onSuccess: invalidate }),
    createUser: useMutation({ mutationFn: (dto: Parameters<typeof adminApi.createUser>[0]) => adminApi.createUser(dto), onSuccess: invalidate }),
    cancelRequest: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.cancelRequest(id, reason), onSuccess: invalidate }),
    reassign: useMutation({ mutationFn: ({ id, garageId, reason }: { id: string; garageId: string; reason?: string }) => adminApi.reassignRequest(id, garageId, reason), onSuccess: invalidate }),
    overrideStatus: useMutation({ mutationFn: ({ id, status, reason }: { id: string; status: string; reason: string }) => adminApi.overrideStatus(id, status, reason), onSuccess: invalidate }),
    updatePayout: useMutation({ mutationFn: ({ id, payoutStatus }: { id: string; payoutStatus: string }) => adminApi.updatePayout(id, payoutStatus), onSuccess: invalidate }),
    setReviewVisibility: useMutation({ mutationFn: ({ id, isHidden }: { id: string; isHidden: boolean }) => adminApi.setReviewVisibility(id, isHidden), onSuccess: invalidate }),
    deleteReview: useMutation({ mutationFn: (id: string) => adminApi.deleteReview(id), onSuccess: invalidate }),
    updateSettings: useMutation({ mutationFn: (dto: Parameters<typeof adminApi.updateSettings>[0]) => adminApi.updateSettings(dto), onSuccess: invalidate }),
    createCatalog: useMutation({
      mutationFn: (dto: Parameters<typeof adminApi.createCatalog>[0]) => adminApi.createCatalog(dto),
      onSuccess: () => {
        invalidate();
        void qc.invalidateQueries({ queryKey: ['services-catalog'] });
        void qc.invalidateQueries({ queryKey: ['garage-services'] });
      },
    }),
    updateCatalog: useMutation({
      mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminApi.updateCatalog>[1] }) => adminApi.updateCatalog(id, dto),
      onSuccess: () => {
        invalidate();
        void qc.invalidateQueries({ queryKey: ['services-catalog'] });
        void qc.invalidateQueries({ queryKey: ['garage-services'] });
      },
    }),
    deleteCatalog: useMutation({
      mutationFn: (id: string) => adminApi.deleteCatalog(id),
      onSuccess: () => {
        invalidate();
        void qc.invalidateQueries({ queryKey: ['services-catalog'] });
        void qc.invalidateQueries({ queryKey: ['garage-services'] });
      },
    }),
  };
}
