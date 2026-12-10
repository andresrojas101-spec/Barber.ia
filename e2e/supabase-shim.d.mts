export const TEST_PASSWORD: string;
export const ANON_KEY: string;
export const SERVICE_KEY: string;
export function signJwt(payload: Record<string, unknown>): string;
export function startShim(port?: number): Promise<import("node:http").Server>;
