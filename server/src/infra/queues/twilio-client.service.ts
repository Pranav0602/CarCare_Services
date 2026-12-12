import { Twilio } from 'twilio';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Values that indicate Twilio is not really configured. */
const PLACEHOLDER_PATTERNS = [
  'change-me',
  'change_me',
  'changeme',
  'your-',
  'your_',
  'your',
  'placeholder',
  'xxxx',
  'xxx',
  'todo',
  'example',
  'test',
  'dummy',
  'secret',
];

function isPlaceholder(value: string | undefined | null): boolean {
  if (!value) return true;
  const v = value.trim();
  if (v === '') return true;
  const lower = v.toLowerCase();
  // Reject obvious template placeholders, e.g. change-me-*, +1xxxxxxxxxx, ACXXXX...
  if (PLACEHOLDER_PATTERNS.some((p) => lower.includes(p))) return true;
  // Reject all-same-character filler like '0000', 'aaaa'.
  if (/^(.)\1+$/.test(v)) return true;
  return false;
}

/** `TWILIO_FROM` must be a real sender; reject empty/placeholder. */
function isValidFrom(from: string | undefined | null): boolean {
  if (isPlaceholder(from)) return false;
  const v = (from ?? '').trim();
  // Phone senders start with '+'; alphanumeric sender IDs are short. Reject whitespace-only.
  return v.length > 0;
}

@Injectable()
export class TwilioClientService {
  private readonly client: Twilio | null;
  private readonly from: string;
  private readonly configured: boolean;
  private readonly logger = new Logger(TwilioClientService.name);

  constructor(private readonly config: ConfigService) {
    const accountSid = (this.config.get('TWILIO_ACCOUNT_SID') ?? '').trim();
    const authToken = (this.config.get('TWILIO_AUTH_TOKEN') ?? '').trim();
    this.from = (this.config.get('TWILIO_FROM') ?? '').trim();

    const sidOk = !isPlaceholder(accountSid) && accountSid.startsWith('AC');
    const tokenOk = !isPlaceholder(authToken);
    const fromOk = isValidFrom(this.from);
    this.configured = sidOk && tokenOk && fromOk;

    if (!this.configured) {
      this.logger.warn(
        'Twilio not fully configured (TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM missing or placeholder); ' +
          'SMS sending is disabled. OTPs remain available in Redis' +
          (process.env.NODE_ENV === 'production' ? '.' : ' and are logged for local testing.'),
      );
      this.client = null;
    } else {
      this.client = new Twilio(accountSid, authToken);
    }
  }

  /** Whether Twilio credentials + sender are configured (non-placeholder). */
  isConfigured(): boolean {
    return this.configured;
  }

  async sendMessage(to: string, body: string): Promise<string | null> {
    if (!to || !body) return null;

    if (!this.configured || !this.client) {
      // Do NOT call Twilio's API with missing/placeholder credentials.
      this.logger.warn(`Twilio not configured; skipping SMS to ${to}.`);
      if (process.env.NODE_ENV !== 'production') {
        // Safe local-testing output: target + message (OTP), never in production.
        this.logger.log(`[dev] SMS not sent. to=${to} body=${body}`);
      }
      return null;
    }

    const message = await this.client.messages.create({ to, from: this.from, body });
    this.logger.log(`SMS sent to ${to} sid=${message.sid}`);
    return message.sid ?? null;
  }
}
