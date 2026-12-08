import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/public/cloud-operations')({
  server: { handlers: { POST: async ({ request }) => {
    const { handleCloudOperations } = await import('@/lib/cloud-operations.server');
    return handleCloudOperations(request);
  } } },
});
