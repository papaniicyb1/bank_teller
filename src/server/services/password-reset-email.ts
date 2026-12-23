export class PasswordResetEmailProviderError extends Error {
  constructor(readonly status: number) {
    super("The email provider rejected the password reset message");
    this.name = "PasswordResetEmailProviderError";
  }
}

type PasswordResetEmailInput = {
  apiKey: string;
  fromEmail: string;
  appOrigin: string;
  recipient: string;
  token: string;
};

export async function sendPasswordResetEmail({
  apiKey,
  fromEmail,
  appOrigin,
  recipient,
  token,
}: PasswordResetEmailInput): Promise<void> {
  const resetUrl = new URL("/reset-password", appOrigin);
  resetUrl.hash = new URLSearchParams({ token }).toString();
  const resetLink = resetUrl.toString();

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `PM Finance <${fromEmail}>`,
      to: [recipient],
      subject: "Reset your PM Finance demo password",
      text: `Use this link to continue resetting your PM Finance demo password. It expires in 10 minutes:\n\n${resetLink}\n\nIf you did not request this, ignore this email.`,
      html: `<p>Use this link to continue resetting your PM Finance demo password. It expires in 10 minutes:</p><p><a href="${resetLink}">Continue password reset</a></p><p>If you did not request this, ignore this email.</p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new PasswordResetEmailProviderError(response.status);
  }
}
