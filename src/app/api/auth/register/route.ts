import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";
import { registrationSchema } from "@/lib/auth-validation";
import { prisma } from "@/lib/prisma";
import { encryptTotpSecret, createTotpSecret } from "@/lib/security/totp";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the details and password requirements, then try again." },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const otpSecret = createTotpSecret();

  try {
    const encryptedSecret = encryptTotpSecret(otpSecret);
    const passwordHash = await hash(input.password, 12);
    await prisma.user.create({
      data: {
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: "CUSTOMER",
        status: "PENDING_OTP",
        otpSecret: encryptedSecret,
        customer: {
          create: {
            fullName: input.fullName,
            dateOfBirth: input.dateOfBirth,
            address: input.address,
            kycStatus: "PENDING",
          },
        },
      },
    });

    const issuer = encodeURIComponent(`${siteConfig.brand} Demo`);
    const label = encodeURIComponent(`${siteConfig.brand} Demo:${input.email}`);
    const provisioningUri = `otpauth://totp/${label}?secret=${otpSecret}&issuer=${issuer}&digits=6&period=30`;
    return NextResponse.json({ secret: otpSecret, provisioningUri }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Registration could not be completed with those details." },
        { status: 409 },
      );
    }

    console.error("Customer registration failed", error);
    return NextResponse.json(
      { error: "Registration is temporarily unavailable. Please try again later." },
      { status: 500 },
    );
  }
}
