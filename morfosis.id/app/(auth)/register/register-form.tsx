"use client"

import { z } from "zod";
import Link from "next/link";
import Image from "next/image";
import { Loader2, Mail, Check, X } from "lucide-react";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { registerAction } from "@/actions/register";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

const RegisterSchema = z.object({
    name: z.string().min(2, { message: "Name must be at least 2 characters" }),
    email: z.string().email({ message: "Please enter a valid email address" }),
    password: z.string().min(6, { message: "Password must be at least 6 characters" }),
});

export default function RegisterForm() {
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const searchParams = useSearchParams();
    const inviteToken = searchParams.get("invite");
    const router = useRouter();

    // Fetch invite details
    const [inviteDetails, setInviteDetails] = useState<{ family_name: string, inviter_name?: string } | null>(null);

    useEffect(() => {
        if (inviteToken) {
            import("@/actions/invite").then(({ getInviteDetailsAction }) => {
                getInviteDetailsAction(inviteToken).then(data => {
                    if (data) setInviteDetails(data)
                })
            })
        }
    }, [inviteToken])

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setIsLoading(true);
        setError(null);
        setFieldErrors({});

        const formData = new FormData(e.currentTarget);
        const name = formData.get("name") as string;
        const email = formData.get("email") as string;
        const password = formData.get("password") as string;

        const result = RegisterSchema.safeParse({ name, email, password });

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
            // 1. Create User in Firebase
            const { auth } = await import("@/lib/firebase");
            const { createUserWithEmailAndPassword, updateProfile } = await import("firebase/auth");

            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Update display name immediately in Firebase
            await updateProfile(user, { displayName: name });

            // Get Token
            const token = await user.getIdToken();

            // 2. Sync with Server (Register Action)
            if (inviteToken) {
                formData.append("inviteToken", inviteToken);
            }
            formData.append("token", token);
            formData.delete("password");

            const res = await registerAction(formData);

            if (res.error) {
                setError(res.error);
                setIsLoading(false);
            } else {
                const callbackUrl = searchParams.get("callbackUrl");
                let loginUrl = `/login?verified=true`;
                if (inviteToken) loginUrl += `&invite=${inviteToken}`;
                if (callbackUrl) loginUrl += `&callbackUrl=${encodeURIComponent(callbackUrl)}`;
                router.push(loginUrl);
            }

        } catch (err: any) {
            console.error("Registration Error:", err);
            if (err.code === 'auth/email-already-in-use') {
                setError("Email already in use. Please sign in.");
            } else if (err.code === 'auth/weak-password') {
                setError("Password is too weak.");
            } else {
                setError("Failed to create account. Please try again.");
            }
            setIsLoading(false);
        }
    }

    const handleCancelInvite = () => {
        const params = new URLSearchParams(searchParams.toString())
        params.delete("invite")
        router.replace(`/register?${params.toString()}`)
        setInviteDetails(null)
    }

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
                <p className="text-sm text-gray-500 mt-2">Start managing your family finance</p>

                {inviteDetails ? (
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
                                    Invitation applies automatically
                                </div>
                            </div>
                        </div>
                    </div>
                ) : inviteToken && (
                    <div className="mt-4 p-3 bg-gray-50 text-gray-500 text-xs rounded-lg animate-pulse">
                        Loading invitation details...
                    </div>
                )}
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                {error && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg">{error}</div>}

                {/* Full Name */}
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Full Name</label>
                    <input
                        name="name"
                        type="text"
                        onChange={() => handleInputChange('name')}
                        className={cn(
                            "w-full bg-gray-50 border text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-3 font-medium transition-colors",
                            fieldErrors.name ? "border-red-500 focus:ring-red-500 focus:border-red-500" : "border-gray-200"
                        )}
                        placeholder="John Doe"
                    />
                    {fieldErrors.name && <p className="mt-1 text-xs text-red-500 font-bold">{fieldErrors.name}</p>}
                </div>

                {/* Email */}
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

                {/* Password */}
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Password</label>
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
                    {isLoading ? "Signing Up..." : "Sign Up"}
                </button>
            </form>

            {/* Footer */}
            <div className="mt-8 text-center">
                <p className="text-sm text-gray-500">
                    Already have an account?{" "}
                    <Link
                        href={`/login?${searchParams.toString()}`}
                        className="font-bold text-blue-600 hover:text-blue-500"
                    >
                        Sign In
                    </Link>
                </p>
            </div>
        </div>
    );
}
