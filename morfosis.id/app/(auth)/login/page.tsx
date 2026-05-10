"use client"

import { z } from "zod";
import Link from "next/link";
import Image from "next/image";
import { Loader2, Mail, Check, X } from "lucide-react";
import { signIn } from "next-auth/react"
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const LoginSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address" }),
  password: z.string().min(1, { message: "Password is required" }),
});

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading...</div>}>
      <LoginContent />
    </Suspense>
  )
}

function LoginContent() {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(false);

  async function handleGoogle() {
    setIsLoading(true);
    try {
      const { auth } = await import("@/lib/firebase");
      const { GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");

      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const token = await result.user.getIdToken();

      const callback = searchParams.get("callbackUrl") || (inviteToken ? `/?invite=${inviteToken}` : "/");

      // Pass the Firebase ID Token to NextAuth
      const res = await signIn("credentials", {
        token,
        callbackUrl: callback,
        redirect: false
      });

      if (res?.error) {
        setError("Failed to authenticate with server.");
      } else {
        router.push(callback);
      }
    } catch (error) {
      console.error("Google Sign In Error:", error);
      setError("Failed to sign in with Google.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setFieldErrors({});

    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;

    // Client-side Validation
    const result = LoginSchema.safeParse({ email, password });

    if (!result.success) {
      setIsLoading(false);
      const formattedErrors: Record<string, string> = {};
      const { fieldErrors: flatErrors } = result.error.flatten();

      Object.keys(flatErrors).forEach((key) => {
        if (flatErrors[key as keyof typeof flatErrors]?.[0]) {
          formattedErrors[key] = flatErrors[key as keyof typeof flatErrors]![0];
        }
      });

      setFieldErrors(formattedErrors);
      return;
    }

    try {
      // 1. Firebase Login
      const { auth } = await import("@/lib/firebase");
      const { signInWithEmailAndPassword } = await import("firebase/auth");

      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const token = await userCredential.user.getIdToken();

      const callback = searchParams.get("callbackUrl") || (inviteToken ? `/?invite=${inviteToken}` : "/");

      // 2. NextAuth Session Login (exchange token for session)
      const res = await signIn("credentials", {
        token,
        callbackUrl: callback,
        redirect: false,
      });

      if (res?.error) {
        setError("Failed to create session.");
        setIsLoading(false);
      } else {
        router.push(callback);
      }
    } catch (err: any) {
      console.error("Login Error:", err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError("Invalid email or password");
      } else {
        setError("Something went wrong");
      }
      setIsLoading(false);
    }
  }

  // Invite State
  const searchParams = useSearchParams(); // Requires wrapping in Suspense if not already? Login page is usually dynamic.
  // Actually LoginPage default export might not be wrapped? Next.js app router pages are server components by default but this has "use client".
  // Let's assume we need to deal with searchParams carefully.
  const inviteToken = searchParams.get("invite");
  const [inviteDetails, setInviteDetails] = useState<{ family_name: string, inviter_name?: string } | null>(null);

  // Fetch invite details
  useEffect(() => {
    if (inviteToken) {
      import("@/actions/invite").then(({ getInviteDetailsAction }) => {
        getInviteDetailsAction(inviteToken).then(data => {
          if (data) setInviteDetails(data)
        })
      })
    }
  }, [inviteToken])

  const handleCancelInvite = () => {
    const params = new URLSearchParams(searchParams.toString())
    params.delete("invite")
    router.replace(`/login?${params.toString()}`)
    setInviteDetails(null)
  }

  // ... (handleInputChange)
  const handleInputChange = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-8">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="flex justify-center mb-2">
          <div className="relative h-16 w-50">
            <Image
              src="/morfosis.webp"
              alt="Morfosis"
              fill
              className="object-contain"
              priority
            />
          </div>
        </div>
        <p className="text-sm text-gray-500 mt-2">Sign in to manage your family finance</p>

        {inviteDetails && (
          <div className="mt-6 relative overflow-hidden bg-blue-50/50 border border-blue-100 rounded-xl p-5 text-left transition-all">
            <div className="absolute top-0 right-0 p-3">
              <button
                onClick={handleCancelInvite}
                className="text-gray-400 hover:text-red-500 transition-colors"
                title="Decline Invitation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-start gap-4">
              <div className="h-10 w-10 bg-blue-100/50 text-blue-600 rounded-lg flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5" />
              </div>

              <div className="flex-1">
                <h3 className="text-sm font-bold text-gray-900 mb-1">You&apos;re invited!</h3>
                <p className="text-sm text-gray-600 leading-relaxed mb-3">
                  Join <strong className="text-blue-700">{inviteDetails.family_name}</strong>
                  {inviteDetails.inviter_name && <span className="text-gray-500"> invited by {inviteDetails.inviter_name}</span>}
                </p>

                <div className="flex items-center gap-2 text-xs font-medium text-blue-700 bg-blue-100/50 py-1.5 px-3 rounded-md w-fit">
                  <Check className="h-3.5 w-3.5" />
                  Sign in to join automatically
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Google Button */}
      <button
        type="button"
        onClick={handleGoogle}
        disabled={isLoading}
        className="w-full flex items-center justify-center gap-2 bg-white border border-gray-300 text-gray-700 font-bold rounded-lg px-4 py-2.5 hover:bg-gray-50 transition-colors mb-6 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.84.81-.81z" fill="#FBBC05" />
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
        Sign in with Google
      </button>

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200"></div>
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-gray-500 font-bold">Or continue with</span>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {error && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg">{error}</div>}
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Email</label>
          <input
            name="email"
            type="email"
            onChange={() => handleInputChange('email')}
            className={cn(
              "w-full bg-gray-50 border text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-3 font-medium transition-colors",
              fieldErrors.email ? "border-red-500 focus:ring-red-500 focus:border-red-500" : "border-gray-200"
            )}
            placeholder="name@example.com"
          />
          {fieldErrors.email && <p className="mt-1 text-xs text-red-500 font-bold">{fieldErrors.email}</p>}
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-bold text-gray-500 uppercase">Password</label>
            <Link href="#" className="text-xs font-bold text-blue-600 hover:text-blue-500">
              Forgot Password?
            </Link>
          </div>
          <input
            name="password"
            type="password"
            onChange={() => handleInputChange('password')}
            className={cn(
              "w-full bg-gray-50 border text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-3 font-medium transition-colors",
              fieldErrors.password ? "border-red-500 focus:ring-red-500 focus:border-red-500" : "border-gray-200"
            )}
            placeholder="••••••••"
          />
          {fieldErrors.password && <p className="mt-1 text-xs text-red-500 font-bold">{fieldErrors.password}</p>}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full text-white bg-blue-600 hover:bg-blue-700 focus:ring-4 focus:ring-blue-300 font-bold rounded-lg text-sm px-5 py-3 focus:outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          {isLoading ? "Signing In..." : "Sign In"}
        </button>
      </form>

      {/* Footer */}
      <div className="mt-8 text-center">
        <p className="text-sm text-gray-500">
          Not a member yet?{" "}
          <Link
            href={`/register?${searchParams.toString()}`}
            className="font-bold text-blue-600 hover:text-blue-500"
          >
            Sign Up
          </Link>
        </p>
      </div>
    </div>
  );
}
