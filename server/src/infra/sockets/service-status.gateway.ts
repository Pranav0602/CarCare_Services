import { Server } from 'socket.io';
import {
  WebSocketGateway,
  WebSocketServer,
  ConnectedSocket,
  SubscribeMessage,
  MessageBody,
  OnGatewayConnection,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verify as verifyToken } from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { garages as garagesTable, users as usersTable } from '../database/schema';

export interface ServiceStatusEvent {
  requestId: string;
  status: 'PENDING' | 'QUOTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';
  stage: 'REQUESTED' | 'QUOTED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';
  garageId?: string;
  vehicleId?: string;
  details?: Record<string, unknown>;
}

export interface QuoteSubmittedEvent {
  requestId: string;
  quoteId: string;
  garageId: string;
  total: string | number | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface QuoteUpdatedEvent {
  requestId: string;
  quoteId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  total: string | number | null;
}

interface AuthedSocket {
  join: (room: string) => void;
  disconnect: (close?: boolean) => void;
  handshake: { auth?: Record<string, unknown>; headers?: Record<string, string | string[] | undefined> };
  user?: { sub: string; role: string };
}

@WebSocketGateway({ namespace: 'service', cors: true })
export class ServiceStatusGateway implements OnGatewayConnection {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(ServiceStatusGateway.name);

  constructor(
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
  ) {}

  private accessSecret(): string | null {
    const v = this.config.get<string>('JWT_ACCESS_SECRET');
    if (!v) return this.config.get('NODE_ENV') === 'production' ? null : 'car-care-access-secret';
    return v;
  }

  handleConnection(socket: AuthedSocket) {
    const rawAuth = (socket.handshake?.auth?.token as string | undefined) ?? '';
    const header = socket.handshake?.headers?.authorization;
    const headerToken = Array.isArray(header) ? header[0] : header;
    const token = (rawAuth || (headerToken?.toLowerCase().startsWith('bearer ') ? headerToken.slice(7).trim() : headerToken) || '').trim();
    const secret = this.accessSecret();
    if (!token || !secret) {
      this.logger.warn('socket: rejected unauthenticated connection');
      socket.disconnect(true);
      return;
    }
    try {
      const payload = verifyToken(token, secret) as { sub: string; role: string };
      if (!payload?.sub) throw new Error('bad payload');
      socket.user = { sub: payload.sub, role: payload.role };
    } catch {
      this.logger.warn('socket: rejected invalid token');
      socket.disconnect(true);
    }
  }

  getCustomerRoom(customerId: string): string {
    return `customer:${customerId}`;
  }

  getGarageRoom(garageId: string): string {
    return `garage:${garageId}`;
  }

  getAdminRoom(): string {
    return 'admin:platform';
  }

  joinCustomer(socket: { join: (room: string) => void }, customerId: string) {
    socket.join(this.getCustomerRoom(customerId));
  }

  joinGarage(socket: { join: (room: string) => void }, garageId: string) {
    socket.join(this.getGarageRoom(garageId));
  }

  joinAdmin(socket: { join: (room: string) => void }) {
    socket.join(this.getAdminRoom());
  }

  emitServiceStatus(customerId: string, payload: ServiceStatusEvent) {
    if (!this.server) return;
    this.server.to(this.getCustomerRoom(customerId)).emit('service:status', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitGarageStatus(garageId: string, payload: ServiceStatusEvent) {
    if (!this.server) return;
    this.server.to(this.getGarageRoom(garageId)).emit('service:status', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitQuoteSubmitted(customerId: string, payload: QuoteSubmittedEvent) {
    if (!this.server) return;
    this.server.to(this.getCustomerRoom(customerId)).emit('quote:submitted', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitQuoteUpdated(customerId: string, payload: QuoteUpdatedEvent) {
    if (!this.server) return;
    this.server.to(this.getCustomerRoom(customerId)).emit('quote:updated', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitQuoteUpdatedToGarage(garageId: string, payload: QuoteUpdatedEvent) {
    if (!this.server) return;
    this.server.to(this.getGarageRoom(garageId)).emit('quote:updated', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitMessageNew(targetRoom: string, payload: Record<string, unknown>) {
    if (!this.server) return;
    this.server.to(targetRoom).emit('message:new', { timestamp: new Date().toISOString(), ...payload });
  }

  emitAdminEvent(payload: Record<string, unknown>) {
    if (!this.server) return;
    this.server.to(this.getAdminRoom()).emit('admin:event', { timestamp: new Date().toISOString(), ...payload });
  }

  private async ownsGarage(userId: string, garageId: string): Promise<boolean> {
    try {
      const [row] = await this.db.db.select({ ownerId: garagesTable.ownerId }).from(garagesTable).where(eq(garagesTable.id, garageId)).limit(1);
      return row?.ownerId === userId;
    } catch {
      return false;
    }
  }

  private async isActiveUser(userId: string): Promise<boolean> {
    try {
      const [row] = await this.db.db.select({ accountStatus: usersTable.accountStatus }).from(usersTable).where(eq(usersTable.id, userId)).limit(1);
      return !row || !row.accountStatus || row.accountStatus === 'ACTIVE';
    } catch {
      return true;
    }
  }

  @SubscribeMessage('join:customer')
  async onJoinCustomer(@ConnectedSocket() socket: AuthedSocket, @MessageBody() data?: { customerId: string }) {
    if (!socket.user) return;
    if (!(await this.isActiveUser(socket.user.sub))) return;
    const target = data?.customerId ?? socket.user.sub;
    // Customers only join their own room; garage owners/admins joining a customer room must match that customer.
    if (socket.user.sub !== target) return;
    this.joinCustomer(socket, target);
  }

  @SubscribeMessage('join:garage')
  async onJoinGarage(@ConnectedSocket() socket: AuthedSocket, @MessageBody() data?: { garageId: string }) {
    if (!socket.user || !data?.garageId) return;
    if (socket.user.role === 'ADMIN') {
      this.joinGarage(socket, data.garageId);
      return;
    }
    if (socket.user.role !== 'GARAGE_OWNER') return;
    if (await this.ownsGarage(socket.user.sub, data.garageId)) {
      this.joinGarage(socket, data.garageId);
    }
  }

  @SubscribeMessage('join:admin')
  onJoinAdmin(@ConnectedSocket() socket: AuthedSocket) {
    if (!socket.user || socket.user.role !== 'ADMIN') return;
    this.joinAdmin(socket);
  }
}
