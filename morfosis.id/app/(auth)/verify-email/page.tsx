"use client"

import { useSearchParams, useRouter } from "next/navigation"
import { useEffect, useState, Suspense } from "react"
import { verifyEmailAction } from "@/actions/verify-email"
import { CheckCircle, XCircle, Loader2 } from "lucide-react"
import Link from "next/link"

function VerifyEmailContent() {
    const searchParams = useSearchParams()
    const token = searchParams.get("token")
    const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
    
    useEffect(() => {
        if (!token) {
            setStatus('error')
            return
        }
        
        verifyEmailAction(token).then(res => {
            if (res.success) setStatus('success')
            else setStatus('error')
        })
    }, [token])

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-8 text-center max-w-md w-full">
            <div className="flex justify-center mb-6">
                {status === 'loading' && <Loader2 className="h-12 w-12 text-blue-600 animate-spin" />}
                {status === 'success' && <CheckCircle className="h-12 w-12 text-emerald-500" />}
                {status === 'error' && <XCircle className="h-12 w-12 text-red-500" />}
            </div>
            
            <h1 className="text-xl font-bold text-gray-900 mb-2">
                {status === 'loading' && "Verifying your email..."}
                {status === 'success' && "Email Verified!"}
                {status === 'error' && "Verification Failed"}
            </h1>
            
            <p className="text-sm text-gray-500 mb-6">
                {status === 'loading' && "Please wait while we confirm your email address."}
                {status === 'success' && "Your account has been successfully verified. You can now access your dashboard."}
                {status === 'error' && "The verification link is invalid or has expired."}
            </p>
            
            {status !== 'loading' && (
                <Link 
                    href="/login" 
                    className="inline-block w-full text-white bg-blue-600 hover:bg-blue-700 focus:ring-4 focus:ring-blue-300 font-bold rounded-lg text-sm px-5 py-3 transition-colors"
                >
                    Back to Login
                </Link>
            )}
        </div>
    )
}

export default function VerifyEmailPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <VerifyEmailContent />
        </Suspense>
    )
}
