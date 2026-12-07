import type { Metadata } from "next";
import { AuthHeader } from "@/features/auth/components/auth-header";
import { RegisterForm } from "@/features/auth/components/register-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeader
        title="Create Account"
        description="You can connect your platform accounts after signing in."
        active="/register"
      />
      <RegisterForm />
    </>
  );
}
