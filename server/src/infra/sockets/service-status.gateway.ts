import { Server } from 'socket.io';
import {
  WebSocketGateway,
  WebSocketServer,
  ConnectedSocket,
  SubscribeMessage,
  MessageBody,
} from '@nestjs/websockets';

/**
 * Payload shapes for the real-time stream (`namespace: 'service'`).
 */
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

@WebSocketGateway({ namespace: 'service', cors: true })
export class ServiceStatusGateway {
  @WebSocketServer() server!: Server;

  getCustomerRoom(customerId: string): string {
    return `customer:${customerId}`;
  }

  getGarageRoom(garageId: string): string {
    return `garage:${garageId}`;
  }

  joinCustomer(socket: { join: (room: string) => void }, customerId: string) {
    socket.join(this.getCustomerRoom(customerId));
  }

  joinGarage(socket: { join: (room: string) => void }, garageId: string) {
    socket.join(this.getGarageRoom(garageId));
  }

  emitServiceStatus(customerId: string, payload: ServiceStatusEvent) {
    this.server.to(this.getCustomerRoom(customerId)).emit('service:status', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitGarageStatus(garageId: string, payload: ServiceStatusEvent) {
    this.server.to(this.getGarageRoom(garageId)).emit('service:status', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitQuoteSubmitted(customerId: string, payload: QuoteSubmittedEvent) {
    this.server.to(this.getCustomerRoom(customerId)).emit('quote:submitted', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  emitQuoteUpdated(customerId: string, payload: QuoteUpdatedEvent) {
    this.server.to(this.getCustomerRoom(customerId)).emit('quote:updated', {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  @SubscribeMessage('join:customer')
  onJoinCustomer(@ConnectedSocket() socket: { join: (room: string) => void }, @MessageBody() data?: { customerId: string }) {
    if (data?.customerId) this.joinCustomer(socket, data.customerId);
  }

  @SubscribeMessage('join:garage')
  onJoinGarage(@ConnectedSocket() socket: { join: (room: string) => void }, @MessageBody() data?: { garageId: string }) {
    if (data?.garageId) this.joinGarage(socket, data.garageId);
  }
}
