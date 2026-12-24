import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyUpdate, evaluateUpdate, fetchLatestManifest, type UpdateProgress, type VersionManifest,
} from './updater';

export type UpdateStatus = 'idle' | 'available' | 'updating' | 'error';
export interface UpdateState {
  status: UpdateStatus;
  manifest?: VersionManifest;
  reasons?: string[];
  progress?: UpdateProgress;
  error?: string;
}

const CHECK_INTERVAL_MS = 60_000;
const INITIAL_CHECK_DELAY_MS = 1100;

export function useAppUpdate() {
  const [state, setState] = useState<UpdateState>({ status: 'idle' });
  const busyRef = useRef(false);
  const checkingRef = useRef(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    let initialTimer: number | null = null;
    let intervalTimer: number | null = null;
    const check = async () => {
      if (!aliveRef.current || busyRef.current || checkingRef.current) return;
      checkingRef.current = true;
      try {
        const manifest = await fetchLatestManifest();
        if (!aliveRef.current) return;
        const detection = evaluateUpdate(manifest);
        if (detection.available) {
          setState((prev) => (prev.status === 'updating' ? prev : {
            status: 'available', manifest, reasons: detection.reasons,
          }));
        } else {
          setState((prev) => (prev.status === 'available' ? { status: 'idle' } : prev));
        }
      } catch {
        // Offline / transient network problem: keep the current app usable and try again later.
      } finally {
        checkingRef.current = false;
      }
    };
    const start = () => {
      initialTimer = window.setTimeout(check, INITIAL_CHECK_DELAY_MS);
      intervalTimer = window.setInterval(check, CHECK_INTERVAL_MS);
    };
    start();
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    const onFocus = () => { void check(); };
    const onOnline = () => { void check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      aliveRef.current = false;
      if (initialTimer != null) window.clearTimeout(initialTimer);
      if (intervalTimer != null) window.clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const startUpdate = useCallback(async () => {
    if (busyRef.current) return;
    const manifest = state.manifest;
    if (!manifest) return;
    busyRef.current = true;
    setState({ status: 'updating', manifest, reasons: state.reasons, progress: { percent: 2, label: '准备更新…' } });
    try {
      await applyUpdate(manifest, (progress) => {
        if (aliveRef.current) {
          setState({ status: 'updating', manifest, reasons: state.reasons, progress });
        }
      });
    } catch (error) {
      busyRef.current = false;
      if (aliveRef.current) {
        setState({
          status: 'error', manifest, reasons: state.reasons,
          error: error instanceof Error ? error.message : '更新失败，请稍后重试',
        });
      }
    }
  }, [state.manifest, state.reasons]);

  return { state, startUpdate };
}
