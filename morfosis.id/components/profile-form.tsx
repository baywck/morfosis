"use client"

import { updateProfileAction } from "@/actions/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

interface ProfileFormProps {
    user: {
        name?: string | null;
        email?: string | null;
    }
}

export function ProfileForm({ user }: ProfileFormProps) {
    const { update } = useSession();
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setIsLoading(true);
        setMessage(null);
        
        const formData = new FormData(e.currentTarget);
        
        try {
            const res = await updateProfileAction(formData);
            if (res.error) {
                setMessage({ type: 'error', text: res.error });
            } else {
                const newName = formData.get("name") as string;
                
                // Update client session
                await update({ name: newName });
                
                // Refresh server components (Header, etc.)
                router.refresh();
                
                setMessage({ type: 'success', text: "Profile updated successfully!" });
            }
        } catch (error) {
            setMessage({ type: 'error', text: "Something went wrong" });
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {message && (
                <div className={`p-3 rounded-md text-sm font-medium ${message.type === 'success' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                    {message.text}
                </div>
            )}

            <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input 
                    id="email"
                    value={user?.email || ""} 
                    disabled 
                    className="bg-gray-50 text-gray-500"
                />
                <p className="text-xs text-muted-foreground">Email cannot be changed.</p>
            </div>

            <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input 
                    id="name"
                    name="name"
                    defaultValue={user?.name || ""} 
                    placeholder="Enter your full name"
                    disabled={isLoading}
                />
            </div>

            <div className="flex justify-end pt-4">
                <Button 
                    type="submit" 
                    disabled={isLoading} 
                    className="bg-blue-600 hover:bg-blue-700 font-bold min-w-[140px]"
                >
                    {isLoading ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                        </>
                    ) : (
                        "Save Changes"
                    )}
                </Button>
            </div>
        </form>
    );
}
