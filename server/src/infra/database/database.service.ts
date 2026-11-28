import { Injectable, Inject } from '@nestjs/common';
import * as schema from './schema';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

/**
 * Typed access to the schema defined in ./schema.ts (driven by db/migrations/001_init.sql).
 */
@Injectable()
export class DatabaseService {
  constructor(@Inject('POSTGRES_DATABASE') public readonly db: NodePgDatabase<typeof schema>) {}
}
