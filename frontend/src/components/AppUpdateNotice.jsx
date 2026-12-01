import { useEffect, useState } from 'react';

const checkIntervalMs = 60_000;
const requestTimeoutMs = 10_000;
const reloadAttemptKey = 'vizagbus-app-reload-attempt';
const buildIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const hasInProgressWork = () =>
	/^\/service-admin(?:\/|$)/.test(window.location.pathname) ||
	Boolean(document.querySelector('[data-app-update-draft]')) ||
	document.activeElement?.matches('input, select, textarea, [contenteditable="true"]');

const recordReloadAttempt = (attempt) => {
	try {
		// The version file can update before the CDN serves the matching page.
		if (sessionStorage.getItem(reloadAttemptKey) === attempt) return false;
		sessionStorage.setItem(reloadAttemptKey, attempt);
		return sessionStorage.getItem(reloadAttemptKey) === attempt;
	} catch {
		return false;
	}
};

export default function AppUpdateNotice({ buildId }) {
	const [showNotice, setShowNotice] = useState(false);

	useEffect(() => {
		let activeRequest;
		let offeredReload = false;
		let reloading = false;

		const checkVersion = async () => {
			if (activeRequest || reloading || document.visibilityState !== 'visible') return;

			const controller = new AbortController();
			activeRequest = controller;
			const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);
			try {
				const response = await fetch('/version.json', { cache: 'no-store', signal: controller.signal });
				if (!response.ok) return;
				const version = await response.json();
				if (controller.signal.aborted || document.visibilityState !== 'visible') return;
				if (typeof version?.buildId !== 'string' || !buildIdPattern.test(version.buildId)) return;

				if (version.buildId === buildId) {
					offeredReload = false;
					setShowNotice(false);
					return;
				}

				if (offeredReload) return;
				if (hasInProgressWork() || !recordReloadAttempt(`${buildId}:${version.buildId}`)) {
					offeredReload = true;
					setShowNotice(true);
					return;
				}

				reloading = true;
				window.location.reload();
			} catch {
				// An offline, unavailable or invalid version response is retried on the next check.
			} finally {
				window.clearTimeout(timeout);
				activeRequest = undefined;
			}
		};

		document.addEventListener('visibilitychange', checkVersion);
		window.addEventListener('focus', checkVersion);
		window.addEventListener('pageshow', checkVersion);
		window.addEventListener('online', checkVersion);
		const interval = window.setInterval(checkVersion, checkIntervalMs);
		checkVersion();
		return () => {
			activeRequest?.abort();
			window.clearInterval(interval);
			document.removeEventListener('visibilitychange', checkVersion);
			window.removeEventListener('focus', checkVersion);
			window.removeEventListener('pageshow', checkVersion);
			window.removeEventListener('online', checkVersion);
		};
	}, [buildId]);

	if (!showNotice) return null;

	return (
		<div className="pointer-events-none fixed inset-x-0 bottom-0 z-[1100] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
			<div className="pointer-events-auto mx-auto flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 pl-4 text-ink shadow-xl dark:border-white/15 dark:bg-slate-900">
				<p role="status" className="text-sm font-bold">A new version is available.</p>
				<button
					type="button"
					onClick={() => window.location.reload()}
					className="min-h-11 shrink-0 rounded-xl bg-brand-dark px-3.5 text-sm font-bold text-white hover:bg-brand"
				>
					Reload now
				</button>
			</div>
		</div>
	);
}
