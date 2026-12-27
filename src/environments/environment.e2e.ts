export const environment = {
  production: false,
  apiUrl: 'http://localhost:3100',
  firebaseEmulators: {
    auth: 'http://127.0.0.1:9099',
    firestore: { host: '127.0.0.1', port: 8085 },
  } as { auth: string; firestore: { host: string; port: number } } | null,
};
