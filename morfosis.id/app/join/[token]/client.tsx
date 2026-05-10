'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { joinFamilyAction } from '@/actions/invite';
import { Button } from '@/components/ui/button';
import { Loader2, UserPlus, Smartphone, Globe, AlertCircle, CheckCircle2 } from 'lucide-react';

interface InviteDetails {
    family_name: string;
    inviter_name: string | null;
    email: string | null;
    family_id: string;
    is_member: boolean;
}

export default function JoinRedirector({ token, details }: { token: string, details: InviteDetails }) {
    const router = useRouter();
    const [status, setStatus] = useState<'checking' | 'redirecting' | 'failed' | 'joining' | 'success'>('checking');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        // Only attempt auto-redirect if not already member and just landed
        if (details.is_member) {
            setStatus('success');
            return;
        }

        // Deep link URL
        const appUrl = `morfosismobile://join-family?token=${token}`;

        // Attempt to open the app automatically on load
        window.location.href = appUrl;
        setStatus('redirecting');

        // Fallback: If app doesn't open within a short timeout, show the options
        const timeout = setTimeout(() => {
            if (status === 'redirecting') {
                setStatus('failed');
            }
        }, 3000);

        return () => clearTimeout(timeout);
    }, [token, details.is_member]);

    const handleWebJoin = async () => {
        setStatus('joining');
        setError(null);

        try {
            const res = await joinFamilyAction(token);
            if (res.error) {
                if (res.error === "Not authenticated") {
                    // Redirect to login with both invite and callback
                    router.push(`/login?invite=${token}&callbackUrl=/join/${token}`);
                    return;
                }
                setError(res.error);
                setStatus('failed');
            } else {
                setStatus('success');
                // Redirect to dashboard after a short delay
                setTimeout(() => {
                    router.push('/');
                }, 2000);
            }
        } catch (e) {
            setError("Something went wrong. Please try again.");
            setStatus('failed');
        }
    };

    if (status === 'success' || details.is_member) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
                <div className="bg-white p-10 rounded-3xl shadow-xl max-w-sm w-full text-center border border-gray-100">
                    <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <CheckCircle2 size={40} className="text-green-600" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome!</h1>
                    <p className="text-gray-600 mb-8">
                        {details.is_member
                            ? `You are already a member of ${details.family_name}.`
                            : `You have successfully joined ${details.family_name}!`}
                    </p>
                    <Button
                        onClick={() => router.push('/')}
                        className="w-full bg-gray-900 h-12 rounded-xl"
                    >
                        Go to Dashboard
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
            <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full border border-gray-100">
                {/* Header Information */}
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4 rotate-3">
                        <UserPlus size={32} className="text-blue-600" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 mb-1">Join Family</h1>
                    <p className="text-gray-500 text-sm">
                        {details.inviter_name ? <span><b className="text-gray-900">{details.inviter_name}</b> has invited you</span> : "You've been invited"} to join
                        <br /><b className="text-gray-900 text-base">{details.family_name}</b>
                    </p>
                </div>

                {error && (
                    <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center gap-3 text-red-600 text-sm">
                        <AlertCircle size={18} />
                        <p>{error}</p>
                    </div>
                )}

                <div className="space-y-4">
                    {/* Mobile App Option */}
                    <div className="bg-blue-50/50 p-5 rounded-2xl border border-blue-100/50">
                        <div className="flex items-center gap-4 mb-4">
                            <div className="w-10 h-10 bg-white rounded-xl shadow-sm border border-blue-100 flex items-center justify-center">
                                <Smartphone size={20} className="text-blue-600" />
                            </div>
                            <div className="flex-1">
                                <h3 className="font-bold text-gray-900">Morfosis Mobile</h3>
                                <p className="text-xs text-gray-500">Best experience with real-time tracking</p>
                            </div>
                        </div>
                        <a
                            href={`morfosismobile://join-family?token=${token}`}
                            className="block w-full bg-blue-600 text-white text-center font-bold py-3.5 rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200"
                            onClick={() => setStatus('redirecting')}
                        >
                            Open in App
                        </a>
                        <p className="text-[10px] text-center text-gray-400 mt-3 italic">
                            Requires Morfosis Mobile app installed.
                        </p>
                    </div>

                    <div className="relative flex items-center justify-center py-2">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-gray-100"></div>
                        </div>
                        <div className="relative bg-white px-4">
                            <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">Or</span>
                        </div>
                    </div>

                    {/* Web Option */}
                    <button
                        onClick={handleWebJoin}
                        disabled={status === 'joining'}
                        className="w-full flex items-center gap-4 p-5 bg-white border border-gray-200 rounded-2xl hover:bg-gray-50 transition-colors group"
                    >
                        <div className="w-10 h-10 bg-gray-50 rounded-xl group-hover:bg-white border border-gray-100 flex items-center justify-center transition-colors">
                            {status === 'joining' ? <Loader2 size={20} className="animate-spin text-gray-400" /> : <Globe size={20} className="text-gray-600" />}
                        </div>
                        <div className="flex-1 text-left">
                            <h3 className="font-bold text-gray-900">Join via Web App</h3>
                            <p className="text-xs text-gray-500">Fast join without installation</p>
                        </div>
                    </button>
                </div>

                <div className="mt-8 pt-6 border-t border-gray-50 text-center">
                    Don't have an account? <a href={`/register?invite=${token}&callbackUrl=/join/${token}`} className="text-blue-600 font-bold hover:underline">Sign Up</a>
                </div>
            </div>
        </div>
    );
}
