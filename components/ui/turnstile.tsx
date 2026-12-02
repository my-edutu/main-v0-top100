'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { preconnect } from 'react-dom';
import { loadTurnstile } from '@/lib/auth/turnstile-script';

interface TurnstileProps {
    onVerify: (token: string) => void;
    onError?: () => void;
    onExpire?: () => void;
    action?: string;
}

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const configurationErrors = new Set(['110100', '110110', '110200', '400020', '400021', '400070']);
type Phase = 'loading' | 'checking' | 'interactive' | 'verified' | 'offline' | 'retrying' | 'failed' | 'configuration' | 'unsupported';
const messages: Partial<Record<Phase, string>> = {
    loading: 'Loading security check…',
    offline: 'You’re offline. Verification will resume when you reconnect.',
    retrying: 'Connection interrupted. Retrying the security check…',
    failed: 'The security check couldn’t finish. Check your connection and try again.',
    configuration: 'The security check is unavailable. Please contact support.',
    unsupported: 'Open this page in an up-to-date browser to complete the security check.',
};

export function TurnstileCaptcha({ onVerify, onError, onExpire, action }: TurnstileProps) {
    const container = useRef<HTMLDivElement>(null);
    const [attempt, setAttempt] = useState(0);
    const [phase, setPhase] = useState<Phase>('loading');
    const autoRetried = useRef(false);
    const verified = useEffectEvent(onVerify);
    const invalidate = useEffectEvent((expired: boolean) => {
        const callback = expired ? onExpire ?? onError : onError ?? onExpire;
        callback?.();
    });
    if (siteKey) preconnect('https://challenges.cloudflare.com');

    useEffect(() => {
        const target = container.current;
        if (!target || !siteKey) return;
        let active = true;
        let stopped = false;
        let widgetId: string | null | undefined;
        let timer: ReturnType<typeof setTimeout>;
        function fail(reason: 'failed' | 'configuration' | 'unsupported' = 'failed') {
            if (!active || stopped) return;
            stopped = true;
            clearTimeout(timer);
            invalidate(false);
            if (!navigator.onLine) {
                setPhase('offline');
            } else if (reason === 'failed' && !autoRetried.current) {
                autoRetried.current = true;
                setPhase('retrying');
                timer = setTimeout(() => {
                    setPhase('loading');
                    setAttempt(value => value + 1);
                }, 2000);
            } else {
                setPhase(reason);
            }
        }
        function watch() {
            clearTimeout(timer);
            timer = setTimeout(() => fail(), 35_000);
        }
        function offline() {
            stopped = true;
            clearTimeout(timer);
            invalidate(false);
            setPhase('offline');
        }
        function online() {
            setPhase('loading');
            autoRetried.current = false;
            setAttempt(value => value + 1);
        }
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        if (!navigator.onLine) offline();
        else {
            void loadTurnstile().then(api => {
                if (!active || stopped) return;
                setPhase('checking');
                watch();
                widgetId = api.render(target, {
                    sitekey: siteKey, action, theme: 'light',
                    size: target.clientWidth > 0 && target.clientWidth < 300 ? 'compact' : 'flexible',
                    retry: 'never', 'refresh-expired': 'auto', 'refresh-timeout': 'never',
                    callback(token) {
                        if (!active || stopped) return;
                        clearTimeout(timer);
                        autoRetried.current = false;
                        setPhase('verified');
                        verified(token);
                    },
                    'expired-callback'() {
                        if (!active || stopped) return;
                        invalidate(true);
                        setPhase('checking');
                        watch();
                    },
                    'before-interactive-callback'() {
                        if (!active || stopped) return;
                        clearTimeout(timer);
                        setPhase('interactive');
                    },
                    'after-interactive-callback'() {
                        if (active && !stopped) watch();
                    },
                    'timeout-callback': () => fail(),
                    'unsupported-callback': () => fail('unsupported'),
                    'error-callback'(code) {
                        fail(configurationErrors.has(String(code)) ? 'configuration' : 'failed');
                        return true;
                    },
                });
                if (!widgetId) fail();
            }).catch(() => fail());
        }
        return () => {
            active = false;
            clearTimeout(timer);
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', online);
            if (widgetId) window.turnstile?.remove(widgetId);
        };
    }, [action, attempt]);

    if (!siteKey) return null;
    const showWidget = ['checking', 'interactive', 'verified'].includes(phase);
    function retry() {
        setPhase('loading');
        autoRetried.current = false;
        setAttempt(value => value + 1);
    }
    return (
        <div className="w-full min-w-0">
            <div ref={container} className={showWidget ? 'flex min-h-16 justify-center' : 'invisible h-0 overflow-hidden'} />
            {phase === 'interactive' && <button type="button" className="mt-1 min-h-10 text-sm text-orange-800 underline underline-offset-4" onClick={retry}>Restart security check</button>}
            {messages[phase] && <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">
                <span role="status">{messages[phase]}</span>
                {phase === 'failed' && <button type="button"
                    className="min-h-10 font-semibold text-orange-800 underline underline-offset-4"
                    onClick={retry}>Try again</button>}
            </div>}
        </div>
    );
}

/**
 * Verify CAPTCHA token on the server
 * Call this function before processing form submissions
 */
export async function verifyCaptcha(token: string, action?: 'login' | 'admin_login'): Promise<boolean> {
    try {
        const response = await fetch('/api/verify-captcha', {
            signal: AbortSignal.timeout(15_000),
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ token, ...(action ? { action } : {}) }),
        });

        const data = await response.json();
        return response.ok && data.success === true;
    } catch (error) {
        console.error('CAPTCHA verification error:', error);
        return false;
    }
}
