/** Client-side idempotency keys: one key per user intent (submit / approve / stage). */
export function newIdempotencyKey(): string {
  const rand = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${rand(8)}-${rand(4)}-4${rand(3)}-${rand(4)}-${rand(12)}`;
}

export function idempotencyHeaders(key?: string | null): { headers: Record<string, string> } | undefined {
  return key ? { headers: { 'Idempotency-Key': key } } : undefined;
}
