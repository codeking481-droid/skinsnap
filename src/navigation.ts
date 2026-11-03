import { router } from 'expo-router';
import { developmentAnalysisEnabled } from './releasePolicy';

export type BackFallback = '/' | '/upload' | '/analysis' | '/results' | '/details' | '/recommendations' | '/routine' | '/progress';

export function backOrReplace(fallback: BackFallback): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

export function getScanRoute(): '/upload' | { pathname: '/upload'; params: { test: 'live' } } {
  return developmentAnalysisEnabled(__DEV__, process.env.EXPO_PUBLIC_AI_DEV_TEST_MODE)
    ? { pathname: '/upload', params: { test: 'live' } }
    : '/upload';
}
