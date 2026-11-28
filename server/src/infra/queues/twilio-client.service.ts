import { Twilio } from 'twilio';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TwilioClientService {
  private readonly client: Twilio;
  private readonly from: string;
  private readonly logger = new Logger(TwilioClientService.name);

  constructor(private readonly config: ConfigService) {
    const accountSid = this.config.get('TWILIO_ACCOUNT_SID');
    const authToken = this.config.get('TWILIO_AUTH_TOKEN');
    this.from = this.config.get('TWILIO_FROM', '+1XXXXXXXXXX');
    if (!accountSid || !authToken) {
      this.logger.warn('Twilio credentials missing; SMS sending is disabled in development');
    }
    this.client = new Twilio(accountSid ?? '', authToken ?? '');
  }

  async sendMessage(to: string, body: string): Promise<string | null> {
    if (!to || !body) return null;
    const message = await this.client.messages.create({ to, from: this.from, body });
    this.logger.log(`SMS sent to ${to} sid=${message.sid}`);
    return message.sid ?? null;
  }
}
