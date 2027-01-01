import { Injectable, Inject, Logger, OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import * as schema from './schema';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

/**
 * Columns the Drizzle schema selects from `users` on every auth lookup
 * (001_init.sql base columns + 003_multi_user_roles.sql additions).
 * Keep in sync with ./schema.ts `users` and db/migrations/003_multi_user_roles.sql.
 */
export const REQUIRED_USERS_COLUMNS = [
  'id',
  'phone',
  'email',
  'full_name',
  'avatar_url',
  'role',
  'password_hash',
  'is_verified',
  'account_status',
  'suspension_reason',
  'suspended_at',
  'suspended_by',
  'last_login_at',
  'must_change_password',
  'created_at',
  'updated_at',
] as const;

export function missingUsersColumns(present: Iterable<string>): string[] {
  const have = new Set(present);
  return REQUIRED_USERS_COLUMNS.filter((column) => !have.has(column));
}

/**
 * Typed access to the schema defined in ./schema.ts (driven by db/migrations/001_init.sql).
 *
 * Fail-fast schema check: if migration 003 was never applied to this database,
 * every `select().from(users)` (OTP verify, login, /auth/me) fails at runtime
 * with a raw Drizzle "column does not exist" error. Detect that drift at
 * startup instead, with the exact missing columns and the remedy.
 */
@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(@Inject('POSTGRES_DATABASE') public readonly db: NodePgDatabase<typeof schema>) {}

  async onModuleInit(): Promise<void> {
    let present: string[];
    try {
      const result = await this.db.execute<{ column_name: string }>(
        sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'users'`,
      );
      present = (result.rows ?? []).map((row) => row.column_name);
    } catch (err) {
      throw new Error(
        `Database schema check failed (could not read users columns): ${(err as Error)?.message || err}`,
      );
    }

    const missing = missingUsersColumns(present);
    if (missing.length > 0) {
      const message =
        `users table is missing column(s): ${missing.join(', ')}. ` +
        'Apply pending migrations in order (001, 002, 003), e.g. from server/: ' +
        'node scripts/apply-migration.cjs ../db/migrations/003_multi_user_roles.sql';
      this.logger.error(message);
      throw new Error(message);
    }
    this.logger.log(`users schema OK (${REQUIRED_USERS_COLUMNS.length} required columns present)`);
  }
}
