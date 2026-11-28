import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  health() {
    return { status: 'ok', service: 'car-care-backend', timestamp: new Date().toISOString() };
  }
}
