// Error-state copy by HTTP status (roadmap P1-UI-13). Retry is offered only where retrying can help.
export interface ErrorCopy {
  title: string;
  description: string;
  retry: boolean;
}

export function errorCopy(status: number | null | undefined): ErrorCopy {
  switch (status) {
    case 401:
      return { title: 'Your session has ended', description: 'Sign in again to continue.', retry: false };
    case 403:
      return {
        title: 'You do not have access',
        description: 'Ask an administrator for the permission this page needs.',
        retry: false,
      };
    case 404:
      return { title: 'Not found', description: 'This item does not exist or was removed.', retry: false };
    case 0:
      return { title: 'You are offline', description: 'Check your connection, then try again.', retry: true };
    default:
      return {
        title: 'Something went wrong',
        description: 'The data could not be loaded. Try again in a moment.',
        retry: true,
      };
  }
}
