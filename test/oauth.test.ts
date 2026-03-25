import { describe, it, expect, vi } from 'vitest';
import { OAuthClient } from '../src/oauth.js';
import type { OAuthTokenResponse } from '../src/types.js';

describe('oauth.ts', () => {
  it('fetches token on first call', async () => {
    const mockResponse: OAuthTokenResponse = {
      access_token: 'tok',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'chat:read chat:write',
    };

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    });

    const client = new OAuthClient('test-id', 'test-secret', fetchFn as any);
    const token = await client.getToken();

    expect(token).toBe('tok');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('caches token on subsequent calls', async () => {
    const mockResponse: OAuthTokenResponse = {
      access_token: 'tok',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'chat:read chat:write',
    };

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    });

    const client = new OAuthClient('test-id', 'test-secret', fetchFn as any);
    
    const token1 = await client.getToken();
    const token2 = await client.getToken();

    expect(token1).toBe('tok');
    expect(token2).toBe('tok');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('refreshes expired token', async () => {
    const mockResponse1: OAuthTokenResponse = {
      access_token: 'tok1',
      token_type: 'Bearer',
      expires_in: 0, // Will expire immediately
      scope: 'chat:read chat:write',
    };

    const mockResponse2: OAuthTokenResponse = {
      access_token: 'tok2',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'chat:read chat:write',
    };

    const fetchFn = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse1,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse2,
      });

    const client = new OAuthClient('test-id', 'test-secret', fetchFn as any);
    
    const token1 = await client.getToken();
    expect(token1).toBe('tok1');

    // Wait for expiry
    await new Promise(resolve => setTimeout(resolve, 10));

    const token2 = await client.getToken();
    expect(token2).toBe('tok2');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('throws on failed request', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    const client = new OAuthClient('test-id', 'test-secret', fetchFn as any);

    await expect(client.getToken()).rejects.toThrow(/OAuth token request failed: 401/);
  });

  it('invalidate forces refresh', async () => {
    const mockResponse1: OAuthTokenResponse = {
      access_token: 'tok1',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'chat:read chat:write',
    };

    const mockResponse2: OAuthTokenResponse = {
      access_token: 'tok2',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'chat:read chat:write',
    };

    const fetchFn = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse1,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse2,
      });

    const client = new OAuthClient('test-id', 'test-secret', fetchFn as any);
    
    const token1 = await client.getToken();
    expect(token1).toBe('tok1');

    client.invalidate();

    const token2 = await client.getToken();
    expect(token2).toBe('tok2');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
