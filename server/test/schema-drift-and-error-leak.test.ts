import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { REQUIRED_USERS_COLUMNS, missingUsersColumns } from '../src/infra/database/database.service';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';

// Columns present when only 001_init.sql was applied (the garage-OTP incident DB).
const COLUMNS_001_ONLY = [
  'id',
  'phone',
  'email',
  'full_name',
  'avatar_url',
  'role',
  'password_hash',
  'is_verified',
  'created_at',
  'updated_at',
];

test('missingUsersColumns flags exactly the 003 columns on a 001-only database', () => {
  assert.deepEqual(missingUsersColumns(COLUMNS_001_ONLY), [
    'account_status',
    'suspension_reason',
    'suspended_at',
    'suspended_by',
    'last_login_at',
    'must_change_password',
  ]);
});

test('missingUsersColumns is empty when all required columns are present', () => {
  assert.deepEqual(missingUsersColumns(REQUIRED_USERS_COLUMNS), []);
  assert.deepEqual(missingUsersColumns([...REQUIRED_USERS_COLUMNS, 'extra']), []);
});

function captureFilterOutput(exception: unknown) {
  let statusCode = 0;
  let body: any = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    send(payload: unknown) {
      body = payload;
      return this;
    },
  };
  const host: any = {
    switchToHttp: () => ({
      getResponse: () => res,
      getRequest: () => ({ method: 'POST', originalUrl: '/auth/garage/register-or-login', url: '/auth/garage/register-or-login' }),
    }),
  };
  new GlobalExceptionFilter().catch(exception, host);
  return { statusCode, body };
}

test('500s do not leak raw Drizzle/SQL text (or params) to clients', () => {
  const rawDbError = new Error(
    'Failed query: select "id", ... "must_change_password" from "users" where "users"."phone" = $1 params: +917588528702,1',
  );
  const { statusCode, body } = captureFilterOutput(rawDbError);
  assert.equal(statusCode, 500);
  assert.equal(body.message, 'Internal server error. Please try again later.');
  assert.ok(!String(body.message).includes('Failed query'));
  assert.ok(!String(body.message).includes('+917588528702'));
});

test('client errors (4xx HttpException messages) still pass through', () => {
  const { statusCode, body } = captureFilterOutput(new BadRequestException('Invalid code'));
  assert.equal(statusCode, 400);
  assert.equal(body.message, 'Invalid code');
});
