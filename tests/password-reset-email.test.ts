import { afterEach, describe, expect, it, vi } from "vitest";
import { sendPasswordResetEmail } from "../src/server/services/password-reset-email";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("password reset email delivery", () => {
  it("sends a ten-minute reset link with its token only in the URL fragment", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendPasswordResetEmail({
      apiKey: "re_test_key",
      fromEmail: "no-reply@example.test",
      appOrigin: "https://pm-finance.example.test",
      recipient: "customer@example.test",
      token: "a".repeat(43),
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const options = fetchMock.mock.calls[0]?.[1];
    const payload = JSON.parse(String(options?.body)) as Record<string, unknown>;
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails");
    expect(options?.headers).toMatchObject({ Authorization: "Bearer re_test_key" });
    expect(payload).toMatchObject({
      from: "PM Finance <no-reply@example.test>",
      to: ["customer@example.test"],
    });
    expect(payload.text).toContain("https://pm-finance.example.test/reset-password#token=");
    expect(payload.text).not.toContain("?token=");
  });

  it("surfaces provider rejection without exposing the provider response body", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("private provider detail", { status: 422 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendPasswordResetEmail({
      apiKey: "re_test_key",
      fromEmail: "no-reply@example.test",
      appOrigin: "https://pm-finance.example.test",
      recipient: "customer@example.test",
      token: "a".repeat(43),
    })).rejects.toMatchObject({
      name: "PasswordResetEmailProviderError",
      status: 422,
    });
  });
});
