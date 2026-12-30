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
      transports: ['websocket'],
      auth: { token: accessToken },
      reconnectionAttempts: 5,
    });

    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ['service-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['garage-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['garage-dashboard'] });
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
    socket.on('admin:event', invalidate);

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, role, userId]);
}

export function socketUrlForRequest(): string {
  return `${apiBase()}/service`;
}
