import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { DatabaseService } from './database.service';
import * as schema from './schema';

export const POSTGRES_TOKEN = 'POSTGRES_DATABASE';

@Global()
@Module({
  providers: [DatabaseService, { provide: POSTGRES_TOKEN, useFactory: (config: ConfigService) => {
        const pool = new Pool({
          connectionString: config.get('DATABASE_URL', 'postgresql://postgres:Pranav@2002@localhost:5432/car_services'),
          max: Number(config.get('DATABASE_POOL_MAX', '20')),
          idleTimeoutMillis: 30000,
        });
    const db = drizzle(pool, { schema });
    pool.on('error', (err) => console.error('[postgres] pool error', err.message));
    return db;
  }, inject: [ConfigService] }],
  exports: [DatabaseService, POSTGRES_TOKEN],
})
export class DatabaseModule {}
