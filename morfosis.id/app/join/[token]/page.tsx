import { getInviteDetailsAction } from '@/actions/invite';
import { notFound } from 'next/navigation';
import JoinRedirector from './client';

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;

    const details = await getInviteDetailsAction(token);

    if (!details) {
        notFound();
    }

    return (
        <JoinRedirector token={token} details={details} />
    );
}
