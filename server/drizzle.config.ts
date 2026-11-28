import type { Config } from 'drizzle-kit';

const config = {
  dialect: 'postgresql',
  schema: './src/infra/database/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/car_care',
  },
  verbose: true,
  strict: true,
} satisfies Config;

export default config;
