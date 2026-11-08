# TanStack Query migration (studio)

- Installed `@tanstack/react-query`.
- Added `QueryClientProvider` in `src/app/providers.tsx`.
- `src/lib/api.ts` unchanged; consumers can adopt `useQuery`/`useMutation` incrementally.
- Manual useState/useEffect fetches remain in pages; follow-up conversion pending.
