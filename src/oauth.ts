import type { OAuthTokenResponse, TokenState } from "./types.js";

const TOKEN_URL = "https://zoom.us/oauth/token";
const REFRESH_EARLY_MS = 60_000;

export class OAuthClient {
  private token: TokenState | null = null;

  constructor(
    private clientId: string,
    private clientSecret: string,
    private fetchFn: typeof fetch = fetch
  ) {}

  async getToken(): Promise<string> {
    const now = Date.now();
    if (this.token && now < this.token.expiresAt - REFRESH_EARLY_MS) {
      return this.token.accessToken;
    }

    const credentials = Buffer.from(
      `${this.clientId}:${this.clientSecret}`
    ).toString("base64");
    const body = new URLSearchParams({
      grant_type: "account_credentials",
      account_id: "me",
    });

    const response = await this.fetchFn(TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });

    if (!response.ok) {
      throw new Error(`OAuth token request failed: ${response.status}`);
    }

    const data = (await response.json()) as OAuthTokenResponse;
    this.token = {
      accessToken: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };

    return this.token.accessToken;
  }

  invalidate(): void {
    this.token = null;
  }
}
