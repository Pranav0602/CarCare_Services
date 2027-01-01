import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { apiBase } from '@/api/client';
import { useAuthStore } from '@/store/auth.store';

/**
 * Authenticated Socket.IO connection (`namespace: 'service'`).
 * Joins the role-appropriate room and invalidates TanStack queries on server events.
 */
export function useSocket() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const role = useAuthStore((s) => s.role);
  const userId = useAuthStore((s) => s.userId);
  const garages = useAuthStore((s) => s.garages);

  useEffect(() => {
    if (!accessToken || !userId) return;
    const url = `${apiBase()}/service`;
    const socket: Socket = io(url, {
      transports: ['websocket', 'polling'],
      auth: { token: accessToken },
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ['service-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['garage-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['garage-dashboard'] });
    };

    const invalidateAdminEvent = () => {
      invalidate();
      // Garage verification transitions must refresh the owner's garage list
      // (pending-approval → dashboard) and public garage data.
      void queryClient.invalidateQueries({ queryKey: ['garage-mine'] });
      void queryClient.invalidateQueries({ queryKey: ['garages'] });
    };

    socket.on('connect', () => {
      if (role === 'ADMIN') socket.emit('join:admin', {});
      else if (role === 'GARAGE_OWNER') {
        for (const g of garages) socket.emit('join:garage', { garageId: g.id });
      } else {
        socket.emit('join:customer', { customerId: userId });
      }
    });
    socket.on('service:status', invalidate);
    socket.on('quote:submitted', invalidate);
    socket.on('quote:updated', invalidate);
    socket.on('message:new', invalidate);
    socket.on('admin:event', invalidateAdminEvent);

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
    // `garages` is a dependency on purpose: the connect handler joins one room
    // per garage, and the list is populated asynchronously after sign-in. The
    // previous dep array excluded it, so a cold-start socket connected before
    // loadProfile() joined zero garage rooms for the whole session.
  }, [accessToken, role, userId, garages, queryClient]);
}

export function socketUrlForRequest(): string {
  return `${apiBase()}/service`;
}
